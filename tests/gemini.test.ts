import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  class FakeGoogleGenAI {
    models = { generateContent };
  }
  return { ...actual, GoogleGenAI: FakeGoogleGenAI };
});

const { ApiError } = await import("@google/genai");
const {
  extractDocumentWithGemini,
  generatePlainOrientationWithGemini,
  getGeminiSettings,
  isGeminiEnabled,
  parseLooseNumber,
  sanitizeExtractedDocument,
  buildOrientationPayload,
  EXTRACTION_RESPONSE_SCHEMA,
  EXTRACTION_SYSTEM_INSTRUCTION,
  ORIENTATION_SYSTEM_INSTRUCTION,
  GeminiPassError,
  DEFAULT_GEMINI_MODEL,
  thinkingConfigFor,
} = await import("@/lib/gemini");
const { getDemoSample } = await import("@/data/demo_samples");
const { matchSourcesAndComplaints } = await import("@/lib/sourceMatcher");
const { computeDeterministicRisk, computeFinancialImpact } = await import("@/lib/riskEngine");
const { BCB_FALLBACK } = await import("@/lib/externalApis");

const SETTINGS = { apiKey: "test-key", model: "gemini-3.5-flash-lite", mockMode: false };

function verifiedFor(id: "demo_music_contract" | "demo_store_card" | "demo_energy_solar") {
  const extracted = getDemoSample(id)!.extracted;
  const sources = matchSourcesAndComplaints(extracted, null);
  return {
    extracted,
    companyCheck: null,
    bcbBenchmark: BCB_FALLBACK,
    financialMath: computeFinancialImpact(extracted, BCB_FALLBACK),
    risk: computeDeterministicRisk({ extracted, companyCheck: null, bcbBenchmark: BCB_FALLBACK, consumerComplaints: sources.consumerComplaints }),
    sources,
  };
}

describe("getGeminiSettings", () => {
  it("reads the key, model and mock flag", () => {
    expect(getGeminiSettings({ GEMINI_API_KEY: " abc ", GEMINI_MODEL: "gemini-2.5-pro", NEXT_PUBLIC_USE_MOCK: "false" })).toEqual({
      apiKey: "abc",
      model: "gemini-2.5-pro",
      mockMode: false,
    });
  });

  it("defaults the model and ignores the placeholder key", () => {
    const settings = getGeminiSettings({ GEMINI_API_KEY: "your_google_ai_studio_free_key" });
    expect(settings).toEqual({ apiKey: null, model: DEFAULT_GEMINI_MODEL, mockMode: false });
    expect(isGeminiEnabled(settings)).toBe(false);
  });

  it("disables AI in mock mode even with a key", () => {
    expect(isGeminiEnabled(getGeminiSettings({ GEMINI_API_KEY: "abc", NEXT_PUBLIC_USE_MOCK: "TRUE" }))).toBe(false);
  });
});

describe("thinkingConfigFor", () => {
  it("uses a zero budget on Gemini 2 Flash and a low level on newer Flash models", () => {
    expect(thinkingConfigFor("gemini-2.5-flash")).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfigFor("gemini-2.0-flash-lite")).toEqual({ thinkingBudget: 0 });
    expect(thinkingConfigFor("gemini-3.5-flash-lite")).toEqual({ thinkingLevel: "LOW" });
    expect(thinkingConfigFor("gemini-flash-latest")).toEqual({ thinkingLevel: "LOW" });
  });

  it("leaves Pro models on their default", () => {
    expect(thinkingConfigFor("gemini-2.5-pro")).toBeUndefined();
    expect(thinkingConfigFor("gemini-3.5-pro")).toBeUndefined();
  });
});

describe("parseLooseNumber", () => {
  it.each([
    [18.9, 18.9],
    ["18,9", 18.9],
    ["18,9% a.m.", 18.9],
    ["R$ 20.000,00", 20000],
    ["20.000", 20000],
    ["1412.74", 1412.74],
    ["24 meses", 24],
    ["sem valor", null],
    [null, null],
    [Number.NaN, null],
  ])("parses %s", (input, expected) => {
    expect(parseLooseNumber(input)).toBe(expected);
  });
});

describe("sanitizeExtractedDocument", () => {
  const raw = {
    docType: "credit_card_or_loan",
    documentTitle: "  Proposta   de cartão  ",
    cnpj: "19.131.243/0001-97",
    companyName: "Financeira X",
    monthlyInterestRatePct: "18,9",
    annualFeeBrl: 358.8,
    penaltyAmountBrl: -5,
    contractDurationMonths: "24",
    detectedFlags: ["high_credit_interest", "made_up_flag"],
    extractedClauses: [
      { clauseLabel: "Quadro", originalQuote: "Rotativo: 18,9% a.m.", flagCode: "high_credit_interest", financialValueBrl: null },
      { clauseLabel: "Dup", originalQuote: "Rotativo:   18,9% a.m.", flagCode: "high_credit_interest", financialValueBrl: null },
      { clauseLabel: "Tarifa", originalQuote: "Tarifa de R$ 29,90", flagCode: "hidden_annual_or_admin_fee", financialValueBrl: "29,90" },
      { clauseLabel: "Bad flag", originalQuote: "x", flagCode: "nope" },
      { clauseLabel: "Empty", originalQuote: "   ", flagCode: "unclear_or_one_sided_terms" },
    ],
    ocrConfidenceNote: "",
  };

  it("validates, parses and de-duplicates", () => {
    const doc = sanitizeExtractedDocument(raw);
    expect(doc).toMatchObject({
      docType: "credit_card_or_loan",
      documentTitle: "Proposta de cartão",
      cnpj: "19131243000197",
      monthlyInterestRatePct: 18.9,
      annualFeeBrl: 358.8,
      penaltyAmountBrl: null,
      contractDurationMonths: 24,
    });
    expect(doc.extractedClauses.map((c) => c.clauseLabel)).toEqual(["Quadro", "Tarifa"]);
    expect(doc.extractedClauses[1].financialValueBrl).toBe(29.9);
    expect(doc.detectedFlags).toEqual(["high_credit_interest", "hidden_annual_or_admin_fee"]);
    expect(doc.ocrConfidenceNote).toBeUndefined();
  });

  it("rejects CNPJs that fail the check digits and says so", () => {
    const doc = sanitizeExtractedDocument({ ...raw, cnpj: "19131243000198" });
    expect(doc.cnpj).toBeNull();
    expect(doc.ocrConfidenceNote).toMatch(/CNPJ/);
  });

  it("drops quotes that are not in the source text (anti-hallucination)", () => {
    const doc = sanitizeExtractedDocument(raw, "Texto real: Rotativo: 18,9% a.m. e mais nada.");
    expect(doc.extractedClauses.map((c) => c.clauseLabel)).toEqual(["Quadro"]);
    expect(doc.detectedFlags).toEqual(["high_credit_interest"]);
    expect(doc.ocrConfidenceNote).toMatch(/descartados/);
  });

  it("never throws on garbage", () => {
    for (const garbage of [null, undefined, 42, "texto", [], { docType: 7 }]) {
      const doc = sanitizeExtractedDocument(garbage);
      expect(doc.docType).toBe("other");
      expect(doc.documentTitle).toBe("Outro documento");
      expect(doc.extractedClauses).toEqual([]);
    }
  });
});

describe("extractDocumentWithGemini (mocked SDK)", () => {
  beforeEach(() => {
    generateContent.mockReset();
  });

  it("sends the image inline with a strict JSON schema and system instruction", async () => {
    const demo = getDemoSample("demo_store_card")!;
    generateContent.mockResolvedValue({ text: JSON.stringify(demo.extracted) });

    const doc = await extractDocumentWithGemini({ kind: "image", base64: "AAAA", mimeType: "image/jpeg" }, SETTINGS);
    expect(doc.monthlyInterestRatePct).toBe(18.9);

    const request = generateContent.mock.calls[0][0];
    expect(request.model).toBe("gemini-3.5-flash-lite");
    expect(request.config.thinkingConfig).toEqual({ thinkingLevel: "LOW" });
    expect(request.contents[0].parts[0]).toEqual({ inlineData: { data: "AAAA", mimeType: "image/jpeg" } });
    expect(request.config.responseMimeType).toBe("application/json");
    expect(request.config.responseSchema).toBe(EXTRACTION_RESPONSE_SCHEMA);
    expect(request.config.systemInstruction).toBe(EXTRACTION_SYSTEM_INSTRUCTION);
    expect(request.config.temperature).toBe(0);
    expect(request.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("verifies quotes against the document text in text mode", async () => {
    const demo = getDemoSample("demo_music_contract")!;
    const withInvented = {
      ...demo.extracted,
      extractedClauses: [
        ...demo.extracted.extractedClauses,
        { clauseLabel: "Inventada", originalQuote: "O ARTISTA cederá sua casa à AGÊNCIA.", flagCode: "unclear_or_one_sided_terms", financialValueBrl: null },
      ],
    };
    generateContent.mockResolvedValue({ text: JSON.stringify(withInvented) });
    const doc = await extractDocumentWithGemini({ kind: "text", text: demo.documentText }, SETTINGS);
    expect(doc.extractedClauses).toHaveLength(3);
    expect(doc.detectedFlags).not.toContain("unclear_or_one_sided_terms");
  });

  it("classifies quota, timeout, invalid JSON and blocked responses", async () => {
    const input = { kind: "image" as const, base64: "AAAA", mimeType: "image/png" };

    generateContent.mockRejectedValueOnce(new ApiError({ message: "RESOURCE_EXHAUSTED", status: 429 }));
    await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toMatchObject({ reason: "quota", pass: 1 });

    generateContent.mockRejectedValueOnce(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }));
    await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toMatchObject({ reason: "timeout" });

    generateContent.mockResolvedValueOnce({ text: "not json" });
    await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toMatchObject({ reason: "invalid_output" });

    generateContent.mockResolvedValueOnce({ text: undefined, promptFeedback: { blockReason: "SAFETY" } });
    await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toBeInstanceOf(GeminiPassError);
  });

  describe("transient errors", () => {
    const input = { kind: "image" as const, base64: "AAAA", mimeType: "image/png" };

    it("retries once when Gemini is briefly overloaded (503)", async () => {
      generateContent
        .mockRejectedValueOnce(new ApiError({ message: "UNAVAILABLE", status: 503 }))
        .mockResolvedValueOnce({ text: JSON.stringify(getDemoSample("demo_store_card")!.extracted) });
      await expect(extractDocumentWithGemini(input, SETTINGS)).resolves.toMatchObject({ monthlyInterestRatePct: 18.9 });
      expect(generateContent).toHaveBeenCalledTimes(2);
    });

    it("gives up after one retry", async () => {
      generateContent.mockRejectedValue(new ApiError({ message: "UNAVAILABLE", status: 503 }));
      await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toMatchObject({ reason: "api_error", status: 503 });
      expect(generateContent).toHaveBeenCalledTimes(2);
    });

    it("does not retry client errors such as a retired model (404)", async () => {
      generateContent.mockRejectedValue(new ApiError({ message: "NOT_FOUND", status: 404 }));
      await expect(extractDocumentWithGemini(input, SETTINGS)).rejects.toMatchObject({ reason: "api_error", status: 404 });
      expect(generateContent).toHaveBeenCalledTimes(1);
    });
  });

  it("refuses to call the API without a key", async () => {
    await expect(
      extractDocumentWithGemini({ kind: "text", text: "x" }, { ...SETTINGS, apiKey: null }),
    ).rejects.toBeInstanceOf(GeminiPassError);
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe("generatePlainOrientationWithGemini (mocked SDK)", () => {
  beforeEach(() => {
    generateContent.mockReset();
  });

  it("sends only the verified data, allowed citations and allowed contacts", async () => {
    const data = verifiedFor("demo_music_contract");
    generateContent.mockResolvedValue({ text: "{}" });
    await generatePlainOrientationWithGemini(data, SETTINGS);

    const request = generateContent.mock.calls[0][0];
    const payload = JSON.parse(request.contents[0].parts[0].text);
    expect(Object.keys(payload).sort()).toEqual(
      ["allowedCitations", "allowedContacts", "clausesToExplain", "documentTypeLabel", "verifiedData"].sort(),
    );
    expect(payload.verifiedData).toEqual(JSON.parse(JSON.stringify(data)));
    expect(payload.allowedCitations).toContain("Código Civil (Lei 10.406/2002), Art. 413");
    expect(request.config.systemInstruction).toBe(ORIENTATION_SYSTEM_INSTRUCTION);
    expect(JSON.stringify(request.contents)).not.toContain("inlineData");
  });

  it("falls back field by field when the AI returns nothing usable", async () => {
    generateContent.mockResolvedValue({ text: "{}" });
    const { summary, replacedFields } = await generatePlainOrientationWithGemini(verifiedFor("demo_store_card"), SETTINGS);
    expect(summary.clauses).toHaveLength(3);
    expect(replacedFields).toEqual(expect.arrayContaining(["headline", "overviewPtBr", "nextSteps"]));
  });

  it("builds a payload whose clause list mirrors the extraction", () => {
    const data = verifiedFor("demo_energy_solar");
    const payload = buildOrientationPayload(data) as { clausesToExplain: { clauseLabel: string }[] };
    expect(payload.clausesToExplain.map((c) => c.clauseLabel)).toEqual(data.extracted.extractedClauses.map((c) => c.clauseLabel));
  });
});
