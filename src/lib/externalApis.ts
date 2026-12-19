import type { BcbBenchmark, BrasilApiCompany } from "@/types/analysis";

/* ═══════════════════════════════════════════════════════════════════════
 * Live open-data lookups (no API keys): BrasilAPI (Receita Federal CNPJ)
 * and Banco Central SGS. Every function here is total: it never throws,
 * so a slow or offline public API can never break a document scan.
 * ═══════════════════════════════════════════════════════════════════════ */

export const REQUEST_TIMEOUT_MS = 4000;
export const BCB_SERIES_CODE = "25477";
/** BrasilAPI answers 429 to Node's default fetch User-Agent; a descriptive one is required. */
const USER_AGENT = "LeAI/0.1 (prototipo de orientacao ao consumidor; Team K-MAP)";
/** Retry a 429/5xx once only if the first attempt failed fast enough to leave budget. */
const RETRY_IF_ELAPSED_UNDER_MS = 1500;
const RETRY_DELAY_MS = 350;

/** Plausible range for the BCB revolving credit card monthly rate (guards against bad payloads). */
const BCB_PLAUSIBLE_RANGE_PCT = { min: 1, max: 50 } as const;

const COMPANY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const BCB_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const COMPANY_CACHE_MAX_ENTRIES = 200;

export const BCB_FALLBACK: BcbBenchmark = {
  seriesCode: BCB_SERIES_CODE,
  monthlyAvgRatePct: 14.5,
  referenceDate: "Referência em cache",
  dataSource: "cached_fallback",
};

type CachedCompanySnapshot = Omit<BrasilApiCompany, "companyAgeMonths" | "dataSource" | "fetchedAt">;

/**
 * Snapshot of the public CNPJ used by the built-in music demo, so the demo
 * still shows a company card when BrasilAPI is offline. Only used on an
 * exact CNPJ match.
 */
const DEMO_COMPANY_SNAPSHOTS: Record<string, CachedCompanySnapshot> = {
  "19131243000197": {
    cnpj: "19131243000197",
    razaoSocial: "OPEN KNOWLEDGE BRASIL",
    nomeFantasia: "REDE PELO CONHECIMENTO LIVRE",
    situacaoCadastral: "ATIVA",
    dataInicioAtividade: "2013-10-03",
    cnaePrincipal: "9430-8/00 — Atividades de associações de defesa de direitos sociais",
    capitalSocialBrl: 0,
    uf: "SP",
    municipio: "SAO PAULO",
  },
};

/* ───────────────────────── CNPJ utilities ───────────────────────── */

const CNPJ_PATTERN = /^[0-9A-Z]{12}[0-9]{2}$/;
const DV1_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const DV2_WEIGHTS = [6, ...DV1_WEIGHTS];

/**
 * Normalizes a raw CNPJ string to 14 uppercase characters, or null.
 * Numeric CNPJs follow the spec (`replace(/\D/g, "")`); the alphanumeric
 * format (Receita Federal, from July 2026) is also accepted.
 */
export function normalizeCnpj(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digitsOnly = raw.replace(/\D/g, "");
  if (digitsOnly.length === 14) return digitsOnly;

  const alnum = raw.toUpperCase().replace(/^\s*CNPJ\s*[:\-]?\s*/, "").replace(/[^0-9A-Z]/g, "");
  return CNPJ_PATTERN.test(alnum) ? alnum : null;
}

function cnpjCheckDigit(base: string, weights: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += (base.charCodeAt(i) - 48) * weights[i];
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

/** Validates the two check digits (works for numeric and alphanumeric CNPJs). */
export function isValidCnpj(raw: string | null | undefined): boolean {
  const cnpj = normalizeCnpj(raw);
  if (!cnpj) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const dv1 = cnpjCheckDigit(cnpj.slice(0, 12), DV1_WEIGHTS);
  const dv2 = cnpjCheckDigit(cnpj.slice(0, 12) + String(dv1), DV2_WEIGHTS);
  return cnpj.endsWith(`${dv1}${dv2}`);
}

/** "19131243000197" → "19.131.243/0001-97". Returns input unchanged when not normalizable. */
export function formatCnpj(raw: string): string {
  const cnpj = normalizeCnpj(raw);
  if (!cnpj) return raw;
  return `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`;
}

/* ───────────────────────── Small helpers ───────────────────────── */

/** Whole months elapsed between an ISO date (YYYY-MM-DD) and `now`. */
export function computeAgeInMonths(isoDate: string, now: Date = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

  let months = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month);
  if (now.getDate() < day) months -= 1;
  return Math.max(0, months);
}

function formatCnae(code: unknown, description: unknown): string {
  const digits = String(code ?? "").replace(/\D/g, "");
  const formatted =
    digits.length === 7 ? `${digits.slice(0, 4)}-${digits.slice(4, 5)}/${digits.slice(5)}` : digits;
  const desc = typeof description === "string" ? description.trim() : "";
  if (formatted && desc) return `${formatted} — ${desc}`;
  return formatted || desc || "Não informado";
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** GET JSON with a hard overall deadline (including the optional retry). */
async function fetchJsonWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      });
      if (response.ok) return (await response.json()) as unknown;

      const retryable = response.status === 429 || response.status >= 500;
      if (attempt === 0 && retryable && Date.now() - startedAt < RETRY_IF_ELAPSED_UNDER_MS) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw new HttpError(response.status);
    }
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── In-memory cache (public data only) ───────────────────────── */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const companyCache = new Map<string, CacheEntry<BrasilApiCompany>>();
let bcbCache: CacheEntry<BcbBenchmark> | null = null;

/** Test helper: resets the public-data caches. */
export function clearExternalApiCache(): void {
  companyCache.clear();
  bcbCache = null;
}

function rememberCompany(company: BrasilApiCompany): void {
  if (companyCache.size >= COMPANY_CACHE_MAX_ENTRIES) {
    const oldestKey = companyCache.keys().next().value;
    if (oldestKey !== undefined) companyCache.delete(oldestKey);
  }
  companyCache.set(company.cnpj, { value: company, expiresAt: Date.now() + COMPANY_CACHE_TTL_MS });
}

/* ───────────────────────── BrasilAPI CNPJ lookup ───────────────────────── */

function companyFallback(cnpj: string, fetchedAt: string, notFound: boolean): BrasilApiCompany {
  const snapshot = DEMO_COMPANY_SNAPSHOTS[cnpj];
  if (snapshot && !notFound) {
    return {
      ...snapshot,
      companyAgeMonths: computeAgeInMonths(snapshot.dataInicioAtividade),
      dataSource: "cached_fallback",
      fetchedAt,
    };
  }
  return {
    cnpj,
    razaoSocial: notFound
      ? "CNPJ não encontrado na base pública da Receita Federal"
      : "Consulta à Receita Federal indisponível no momento",
    nomeFantasia: null,
    situacaoCadastral: notFound ? "NÃO ENCONTRADA" : "NÃO CONSULTADA",
    dataInicioAtividade: "",
    companyAgeMonths: null,
    cnaePrincipal: "Não informado",
    capitalSocialBrl: 0,
    uf: "",
    municipio: "",
    dataSource: "unavailable",
    fetchedAt,
  };
}

/**
 * Live Receita Federal company lookup via BrasilAPI.
 * - `null` when the input is not a 14-character CNPJ or fails the check digits
 *   (most likely an OCR misread — no point querying).
 * - `dataSource: "unavailable"` when the API is down, times out, or the CNPJ is
 *   not found. Callers must not score an unavailable record as a company problem.
 * Only public registry fields are kept; partner (QSA) personal data is discarded.
 */
export async function fetchCompanyByCnpj(rawCnpj: string): Promise<BrasilApiCompany | null> {
  const cnpj = normalizeCnpj(rawCnpj);
  if (!cnpj || !isValidCnpj(cnpj)) return null;

  const cached = companyCache.get(cnpj);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const fetchedAt = new Date().toISOString();
  try {
    const data = await fetchJsonWithTimeout(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
    if (!data || typeof data !== "object") return companyFallback(cnpj, fetchedAt, false);
    const d = data as Record<string, unknown>;

    const dataInicioAtividade = asString(d.data_inicio_atividade) ?? "";
    const company: BrasilApiCompany = {
      cnpj,
      razaoSocial: asString(d.razao_social) ?? "Não informado",
      nomeFantasia: asString(d.nome_fantasia),
      situacaoCadastral: (asString(d.descricao_situacao_cadastral) ?? "NÃO INFORMADA").toUpperCase(),
      dataInicioAtividade,
      companyAgeMonths: dataInicioAtividade ? computeAgeInMonths(dataInicioAtividade) : null,
      cnaePrincipal: formatCnae(d.cnae_fiscal, d.cnae_fiscal_descricao),
      capitalSocialBrl: asNumber(d.capital_social) ?? 0,
      uf: asString(d.uf) ?? "",
      municipio: asString(d.municipio) ?? "",
      dataSource: "live_brasilapi",
      fetchedAt,
    };
    rememberCompany(company);
    return company;
  } catch (error) {
    const notFound = error instanceof HttpError && (error.status === 404 || error.status === 400);
    return companyFallback(cnpj, fetchedAt, notFound);
  }
}

/* ───────────────────────── Banco Central SGS benchmark ───────────────────────── */

/** Converts BCB "DD/MM/YYYY" to ISO "YYYY-MM-DD"; returns input unchanged if it doesn't match. */
export function bcbDateToIso(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

/**
 * Latest Banco Central SGS series 25477 value (average monthly revolving
 * credit card interest rate for individuals). Falls back to a cached reference.
 */
export async function fetchBcbCreditCardBenchmark(): Promise<BcbBenchmark> {
  if (bcbCache && bcbCache.expiresAt > Date.now()) return bcbCache.value;

  try {
    const data = await fetchJsonWithTimeout(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${BCB_SERIES_CODE}/dados/ultimos/1?formato=json`,
    );
    if (!Array.isArray(data) || data.length === 0) return BCB_FALLBACK;

    const latest = data[data.length - 1] as Record<string, unknown>;
    const rate = asNumber(latest?.valor);
    const date = asString(latest?.data);
    if (rate === null || !date || rate < BCB_PLAUSIBLE_RANGE_PCT.min || rate > BCB_PLAUSIBLE_RANGE_PCT.max) {
      return BCB_FALLBACK;
    }

    const benchmark: BcbBenchmark = {
      seriesCode: BCB_SERIES_CODE,
      monthlyAvgRatePct: Math.round(rate * 100) / 100,
      referenceDate: bcbDateToIso(date),
      dataSource: "live_bcb_sgs",
    };
    bcbCache = { value: benchmark, expiresAt: Date.now() + BCB_CACHE_TTL_MS };
    return benchmark;
  } catch {
    return BCB_FALLBACK;
  }
}
