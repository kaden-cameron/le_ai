import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeDocumentError, AnalyzeDocumentResponse } from "@/types/analysis";

const mocks = vi.hoisted(() => ({
  settings: { apiKey: null as string | null, model: "gemini-2.5-flash", mockMode: false },
  extract: vi.fn(),
  orient: vi.fn(),
}));

vi.mock("@/lib/gemini", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/gemini")>();
  return {
    ...actual,
    getGeminiSettings: () => mocks.settings,
    extractDocumentWithGemini: mocks.extract,
    generatePlainOrientationWithGemini: mocks.orient,
  };
});

const { POST } = await import("@/app/api/analyze-document/route");
const { GeminiPassError } = await import("@/lib/gemini");
const { guardPlainSummary } = await import("@/lib/plainOrientation");
const { getDemoSample } = await import("@/data/demo_samples");
const { clearExternalApiCache } = await import("@/lib/externalApis");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
let ipCounter = 0;

function nextIp(): string {
  ipCounter++;
  return `203.0.113.${ipCounter}`;
}

function demoRequest(demoSampleId: unknown, ip = nextIp()): Request {
  return new Request("http://localhost/api/analyze-document", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ demoSampleId }),
  });
}

function imageRequest(bytes: Uint8Array<ArrayBuffer>, type = "image/jpeg", field = "image", ip = nextIp()): Request {
  const form = new FormData();
  form.append(field, new Blob([bytes], { type }), "foto.jpg");
  return new Request("http://localhost/api/analyze-document", { method: "POST", body: form, headers: { "x-forwarded-for": ip } });
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeEach(() => {
  clearExternalApiCache();
  // Public APIs offline: the pipeline must degrade gracefully, never throw.
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
  mocks.settings = { apiKey: null, model: "gemini-2.5-flash", mockMode: false };
  mocks.extract.mockReset();
  mocks.orient.mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe("POST /api/analyze-document — demo mode without AI", () => {
  it("runs the full deterministic pipeline for a demo sample", async () => {
    const response = await POST(demoRequest("demo_music_contract"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");

    const body = await json<AnalyzeDocumentResponse>(response);
    expect(body.meta).toMatchObject({ mode: "demo", extraction: "demo_reference", orientation: "deterministic", demoSampleId: "demo_music_contract" });
    expect(body.meta.noticesPtBr.join(" ")).toMatch(/Modo demonstração/);
    expect(body.analysisId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.ephemeralNotice).toMatch(/descartada/);

    expect(body.companyCheck?.dataSource).toBe("cached_fallback");
    expect(body.bcbBenchmark?.dataSource).toBe("cached_fallback");
    expect(body.risk).toMatchObject({ score: 85, level: "high" });
    expect(body.financialMath.monthlyBreakEvenTargetBrl).toBe(833.33);
    expect(body.sources.legislation.every((s) => s.category === "legislation")).toBe(true);
    expect(body.sources.officialGuidance.every((s) => s.category === "official_guidance")).toBe(true);
    expect(body.plainSummary.clauses).toHaveLength(3);
    expect(body.plainSummary.spokenScriptPtBr.length).toBeGreaterThan(100);
    expect(mocks.extract).not.toHaveBeenCalled();
    expect(mocks.orient).not.toHaveBeenCalled();
  });

  it("includes complaints with the mandatory disclaimer for the energy demo", async () => {
    const body = await json<AnalyzeDocumentResponse>(await POST(demoRequest("demo_energy_solar")));
    expect(body.sources.consumerComplaints?.companyMatched).toBe("Enel Distribuição São Paulo");
    expect(body.sources.consumerComplaints?.legalDisclaimer).toBe(
      "Reclamações indicam o histórico de atendimento de uma empresa, mas não provam que uma cláusula ou cobrança seja ilegal.",
    );
    expect(body.meta.noticesPtBr.join(" ")).toMatch(/Receita Federal/);
  });

  it("rejects unknown demo ids", async () => {
    const response = await POST(demoRequest("demo_hacker"));
    expect(response.status).toBe(400);
    expect((await json<AnalyzeDocumentError>(response)).error.code).toBe("unknown_demo_sample");
  });

  it("answers a photo with a clearly labelled demo fallback when AI is off", async () => {
    const response = await POST(imageRequest(JPEG));
    expect(response.status).toBe(200);
    const body = await json<AnalyzeDocumentResponse>(response);
    expect(body.meta.mode).toBe("mock");
    expect(body.meta.noticesPtBr[0]).toMatch(/não da sua foto/);
  });

  it("treats NEXT_PUBLIC_USE_MOCK=true as AI off even with a key", async () => {
    mocks.settings = { apiKey: "key", model: "gemini-2.5-flash", mockMode: true };
    const body = await json<AnalyzeDocumentResponse>(await POST(imageRequest(JPEG)));
    expect(body.meta.mode).toBe("mock");
    expect(mocks.extract).not.toHaveBeenCalled();
  });
});

describe("POST /api/analyze-document — input validation", () => {
  it("rejects files that are not images, whatever their declared type", async () => {
    const response = await POST(imageRequest(new TextEncoder().encode("#!/bin/sh echo hi"), "image/jpeg"));
    expect(response.status).toBe(415);
    expect((await json<AnalyzeDocumentError>(response)).error.code).toBe("unsupported_media_type");
  });

  it("rejects images over 4 MB", async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(JPEG);
    const response = await POST(imageRequest(big));
    expect(response.status).toBe(413);
    expect((await json<AnalyzeDocumentError>(response)).error.code).toBe("file_too_large");
  });

  it("requires the image field", async () => {
    const response = await POST(imageRequest(JPEG, "image/jpeg", "foto"));
    expect(response.status).toBe(400);
    expect((await json<AnalyzeDocumentError>(response)).error.code).toBe("missing_image");
  });

  it("rejects other content types and malformed JSON", async () => {
    const text = await POST(new Request("http://localhost/api/analyze-document", { method: "POST", headers: { "content-type": "text/plain", "x-forwarded-for": nextIp() }, body: "oi" }));
    expect(text.status).toBe(415);
    const bad = await POST(new Request("http://localhost/api/analyze-document", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": nextIp() }, body: "{oops" }));
    expect(bad.status).toBe(400);
  });

  it("accepts PNG, WEBP and HEIC signatures", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    const heic = new TextEncoder().encode("\0\0\0\x18ftypheic\0\0\0\0");
    for (const bytes of [png, webp, heic]) {
      expect((await POST(imageRequest(bytes, "application/octet-stream"))).status).toBe(200);
    }
  });

  it("rate-limits bursts from one client", async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await POST(demoRequest("demo_store_card", ip))).status);
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe("POST /api/analyze-document — AI enabled", () => {
  beforeEach(() => {
    mocks.settings = { apiKey: "test-key", model: "gemini-2.5-flash", mockMode: false };
    mocks.orient.mockImplementation(async (data: Parameters<typeof guardPlainSummary>[1]) => guardPlainSummary({}, data));
  });

  it("reads the photo with Pass 1 and explains it with Pass 2", async () => {
    mocks.extract.mockResolvedValue(structuredClone(getDemoSample("demo_store_card")!.extracted));
    const response = await POST(imageRequest(JPEG));
    expect(response.status).toBe(200);
    const body = await json<AnalyzeDocumentResponse>(response);

    expect(body.meta).toMatchObject({ mode: "ai", extraction: "gemini_vision", orientation: "gemini", demoSampleId: null });
    const [input] = mocks.extract.mock.calls[0];
    expect(input).toEqual({ kind: "image", base64: Buffer.from(JPEG).toString("base64"), mimeType: "image/jpeg" });

    // Pass 2 receives only the verified deterministic data — never the image.
    const [verified] = mocks.orient.mock.calls[0];
    expect(Object.keys(verified).sort()).toEqual(["bcbBenchmark", "companyCheck", "extracted", "financialMath", "risk", "sources"]);
    expect(JSON.stringify(verified)).not.toContain(Buffer.from(JPEG).toString("base64"));
    expect(body.risk.score).toBe(40);
    expect(body.meta.noticesPtBr.join(" ")).toMatch(/em cache/);
  });

  it.each([
    ["quota", 429, "ai_quota_exceeded"],
    ["timeout", 504, "ai_timeout"],
    ["invalid_output", 422, "ai_unreadable_document"],
    ["api_error", 502, "internal_error"],
  ] as const)("maps a Pass 1 %s failure to HTTP %i", async (reason, status, code) => {
    mocks.extract.mockRejectedValue(new GeminiPassError(1, reason));
    const response = await POST(imageRequest(JPEG));
    expect(response.status).toBe(status);
    expect((await json<AnalyzeDocumentError>(response)).error.code).toBe(code);
    expect(mocks.orient).not.toHaveBeenCalled();
  });

  it("falls back to the standard explanation when Pass 2 fails", async () => {
    mocks.extract.mockResolvedValue(structuredClone(getDemoSample("demo_energy_solar")!.extracted));
    mocks.orient.mockRejectedValue(new GeminiPassError(2, "quota"));
    const body = await json<AnalyzeDocumentResponse>(await POST(imageRequest(JPEG)));
    expect(body.meta.orientation).toBe("deterministic");
    expect(body.meta.noticesPtBr.join(" ")).toMatch(/textos padrão/);
    expect(body.plainSummary.clauses).toHaveLength(3);
  });

  it("runs live text extraction for demos and falls back to the reference text on failure", async () => {
    mocks.extract.mockResolvedValueOnce(structuredClone(getDemoSample("demo_music_contract")!.extracted));
    const live = await json<AnalyzeDocumentResponse>(await POST(demoRequest("demo_music_contract")));
    expect(live.meta.extraction).toBe("gemini_text");
    expect(mocks.extract.mock.calls[0][0]).toMatchObject({ kind: "text" });

    mocks.extract.mockRejectedValueOnce(new GeminiPassError(1, "timeout"));
    const fallback = await json<AnalyzeDocumentResponse>(await POST(demoRequest("demo_music_contract")));
    expect(fallback.meta.extraction).toBe("demo_reference");
    expect(fallback.risk.score).toBe(85);
  });
});
