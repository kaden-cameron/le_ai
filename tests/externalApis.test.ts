import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BCB_FALLBACK,
  bcbDateToIso,
  clearExternalApiCache,
  computeAgeInMonths,
  fetchBcbCreditCardBenchmark,
  fetchCompanyByCnpj,
  formatCnpj,
  isValidCnpj,
  normalizeCnpj,
} from "@/lib/externalApis";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const BRASILAPI_OK = {
  cnpj: "19131243000197",
  razao_social: "OPEN KNOWLEDGE BRASIL",
  nome_fantasia: "REDE PELO CONHECIMENTO LIVRE",
  descricao_situacao_cadastral: "ATIVA",
  data_inicio_atividade: "2013-10-03",
  cnae_fiscal: 9430800,
  cnae_fiscal_descricao: "Atividades de associações de defesa de direitos sociais",
  capital_social: 0,
  uf: "SP",
  municipio: "SAO PAULO",
  qsa: [{ nome_socio: "PESSOA FÍSICA QUALQUER" }],
};

describe("CNPJ utilities", () => {
  it("normalizes punctuated numeric CNPJs (spec: strip non-digits)", () => {
    expect(normalizeCnpj("19.131.243/0001-97")).toBe("19131243000197");
    expect(normalizeCnpj("CNPJ: 61.695.227/0001-93")).toBe("61695227000193");
  });

  it("rejects inputs that are not 14 characters", () => {
    expect(normalizeCnpj("123")).toBeNull();
    expect(normalizeCnpj("")).toBeNull();
    expect(normalizeCnpj(null)).toBeNull();
    expect(normalizeCnpj("191312430001970")).toBeNull();
  });

  it("validates check digits", () => {
    expect(isValidCnpj("19131243000197")).toBe(true);
    expect(isValidCnpj("61695227000193")).toBe(true);
    expect(isValidCnpj("19131243000198")).toBe(false);
    expect(isValidCnpj("11111111111111")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
  });

  it("supports the alphanumeric CNPJ format (Receita Federal example)", () => {
    expect(normalizeCnpj("12.ABC.345/01DE-35")).toBe("12ABC34501DE35");
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
    expect(isValidCnpj("12.ABC.345/01DE-36")).toBe(false);
  });

  it("formats for display", () => {
    expect(formatCnpj("19131243000197")).toBe("19.131.243/0001-97");
  });
});

describe("computeAgeInMonths", () => {
  const now = new Date(2026, 11, 18); // 18 Dec 2026

  it("counts whole months", () => {
    expect(computeAgeInMonths("2026-06-18", now)).toBe(6);
    expect(computeAgeInMonths("2026-06-19", now)).toBe(5);
    expect(computeAgeInMonths("2013-10-03", now)).toBe(158);
  });

  it("never returns negative ages and rejects garbage", () => {
    expect(computeAgeInMonths("2027-01-01", now)).toBe(0);
    expect(computeAgeInMonths("not-a-date", now)).toBeNull();
    expect(computeAgeInMonths("2020-13-01", now)).toBeNull();
  });
});

describe("fetchCompanyByCnpj", () => {
  beforeEach(() => clearExternalApiCache());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns null without calling the API for malformed or invalid CNPJs", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchCompanyByCnpj("123")).toBeNull();
    expect(await fetchCompanyByCnpj("19131243000198")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a live BrasilAPI response, sends a User-Agent and drops partner data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(BRASILAPI_OK));
    vi.stubGlobal("fetch", fetchMock);

    const company = await fetchCompanyByCnpj("19.131.243/0001-97");
    expect(company).toMatchObject({
      cnpj: "19131243000197",
      razaoSocial: "OPEN KNOWLEDGE BRASIL",
      nomeFantasia: "REDE PELO CONHECIMENTO LIVRE",
      situacaoCadastral: "ATIVA",
      dataInicioAtividade: "2013-10-03",
      cnaePrincipal: "9430-8/00 — Atividades de associações de defesa de direitos sociais",
      uf: "SP",
      dataSource: "live_brasilapi",
    });
    expect(company?.companyAgeMonths).toBeGreaterThan(100);
    expect(JSON.stringify(company)).not.toContain("PESSOA FÍSICA");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://brasilapi.com.br/api/cnpj/v1/19131243000197");
    expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(/LeAI/);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("caches successful lookups", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(BRASILAPI_OK));
    vi.stubGlobal("fetch", fetchMock);
    await fetchCompanyByCnpj("19131243000197");
    await fetchCompanyByCnpj("19131243000197");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on a fast 429", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "Too Many Requests" }, 429))
      .mockResolvedValueOnce(jsonResponse(BRASILAPI_OK));
    vi.stubGlobal("fetch", fetchMock);
    const company = await fetchCompanyByCnpj("19131243000197");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(company?.dataSource).toBe("live_brasilapi");
  });

  it("reports a not-found CNPJ as unavailable (never scored)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ message: "not found" }, 404)));
    const company = await fetchCompanyByCnpj("61695227000193");
    expect(company?.dataSource).toBe("unavailable");
    expect(company?.situacaoCadastral).toBe("NÃO ENCONTRADA");
  });

  it("falls back to the demo snapshot when the API is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const company = await fetchCompanyByCnpj("19131243000197");
    expect(company?.dataSource).toBe("cached_fallback");
    expect(company?.razaoSocial).toBe("OPEN KNOWLEDGE BRASIL");
  });

  it("returns an unavailable record (not a throw) for unknown CNPJs when the API is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const company = await fetchCompanyByCnpj("61695227000193");
    expect(company?.dataSource).toBe("unavailable");
    expect(company?.companyAgeMonths).toBeNull();
  });

  it("aborts after the 4s timeout and degrades gracefully", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
      ),
    );
    const pending = fetchCompanyByCnpj("61695227000193");
    await vi.advanceTimersByTimeAsync(4000);
    const company = await pending;
    expect(company?.dataSource).toBe("unavailable");
  });
});

describe("fetchBcbCreditCardBenchmark", () => {
  beforeEach(() => clearExternalApiCache());
  afterEach(() => vi.unstubAllGlobals());

  it("parses the latest SGS 25477 value", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([{ data: "01/10/2026", valor: "15.19" }]));
    vi.stubGlobal("fetch", fetchMock);
    const benchmark = await fetchBcbCreditCardBenchmark();
    expect(benchmark).toEqual({
      seriesCode: "25477",
      monthlyAvgRatePct: 15.19,
      referenceDate: "2026-10-01",
      dataSource: "live_bcb_sgs",
    });
    expect(String(fetchMock.mock.calls[0][0])).toContain("bcdata.sgs.25477/dados/ultimos/1?formato=json");
  });

  it("accepts comma decimals", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([{ data: "01/10/2026", valor: "14,8" }])));
    expect((await fetchBcbCreditCardBenchmark()).monthlyAvgRatePct).toBe(14.8);
  });

  it.each([
    ["network error", () => Promise.reject(new TypeError("fetch failed"))],
    ["HTTP 500", () => Promise.resolve(jsonResponse({}, 500))],
    ["empty array", () => Promise.resolve(jsonResponse([]))],
    ["implausible value", () => Promise.resolve(jsonResponse([{ data: "01/10/2026", valor: "450" }]))],
    ["missing value", () => Promise.resolve(jsonResponse([{ data: "01/10/2026" }]))],
  ])("falls back to the cached reference on %s", async (_label, impl) => {
    vi.stubGlobal("fetch", vi.fn(impl));
    expect(await fetchBcbCreditCardBenchmark()).toEqual(BCB_FALLBACK);
  });

  it("uses the spec fallback values", () => {
    expect(BCB_FALLBACK).toEqual({
      seriesCode: "25477",
      monthlyAvgRatePct: 14.5,
      referenceDate: "Referência em cache",
      dataSource: "cached_fallback",
    });
  });

  it("converts BCB dates", () => {
    expect(bcbDateToIso("01/10/2026")).toBe("2026-10-01");
    expect(bcbDateToIso("Referência")).toBe("Referência");
  });
});
