import { DEMO_SAMPLES, getDemoSample, isDemoSampleId, type DemoSample } from "@/data/demo_samples";
import { fetchBcbCreditCardBenchmark, fetchCompanyByCnpj } from "@/lib/externalApis";
import {
  extractDocumentWithGemini,
  GeminiPassError,
  generatePlainOrientationWithGemini,
  getGeminiSettings,
  isGeminiEnabled,
} from "@/lib/gemini";
import { buildDeterministicPlainSummary } from "@/lib/plainOrientation";
import { computeDeterministicRisk, computeFinancialImpact } from "@/lib/riskEngine";
import { matchSourcesAndComplaints } from "@/lib/sourceMatcher";
import type {
  AnalyzeDocumentError,
  AnalyzeDocumentResponse,
  AnalyzeErrorCode,
  ExtractedDocument,
  PipelineMeta,
  PlainSummary,
  VerifiedAnalysisData,
} from "@/types/analysis";
import { MAX_UPLOAD_BYTES } from "@/types/analysis";

/* ═══════════════════════════════════════════════════════════════════════
 * POST /api/analyze-document — the ephemeral "AI sandwich" pipeline.
 *   Pass 1 (AI): visible facts only → ExtractedDocument
 *   Middle (code): BrasilAPI + Banco Central + curated sources + math + score
 *   Pass 2 (AI): plain Portuguese from the verified JSON only (guarded)
 * Images live only in this request's memory and are never written or logged.
 * ═══════════════════════════════════════════════════════════════════════ */

export const maxDuration = 60;

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" } as const;
/** multipart boundaries and headers add a little on top of the file itself */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;

const EPHEMERAL_NOTICE =
  "Sua imagem foi processada apenas na memória do servidor e descartada ao final desta análise. O Lê AÍ não guarda documentos. Para apagar o resultado do seu celular, toque em “Apagar agora” ou feche a aba.";

const NOTICES = {
  mock: "Modo demonstração: a leitura por IA está desligada (sem chave da API ou modo de teste). Mostramos a análise de um exemplo anônimo, não da sua foto.",
  demoMock: "Modo demonstração: a leitura por IA está desligada. Este exemplo anônimo usa o texto já lido e as explicações padrão verificadas do Lê AÍ.",
  demoAiFallback: "A leitura por IA do exemplo não ficou disponível agora; usamos o texto já lido deste exemplo.",
  orientationFallback: "A explicação foi montada com os textos padrão verificados do Lê AÍ, porque a IA não ficou disponível agora.",
  orientationAdjusted: "Alguns trechos da explicação da IA foram trocados por textos padrão verificados do Lê AÍ.",
  companyUnavailable: "Não foi possível consultar a Receita Federal agora. A empresa não entrou na pontuação.",
  bcbCached: "A taxa média do Banco Central usada é um valor de referência em cache, porque a consulta ao vivo não respondeu.",
} as const;

/* ───────────────────────── Responses ───────────────────────── */

function errorResponse(status: number, code: AnalyzeErrorCode, messagePtBr: string, headers: HeadersInit = {}): Response {
  const body: AnalyzeDocumentError = { error: { code, messagePtBr } };
  return Response.json(body, { status, headers: { ...NO_STORE_HEADERS, ...headers } });
}

/* ───────────────────────── Rate limiting (protects the free AI quota) ───────────────────────── */

const requestLog = new Map<string, { count: number; windowStart: number }>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

/** Returns seconds to wait when the client is over the limit, or 0. */
function rateLimitRetryAfter(key: string, now = Date.now()): number {
  if (requestLog.size > 5000) {
    for (const [k, v] of requestLog) if (now - v.windowStart > RATE_LIMIT_WINDOW_MS) requestLog.delete(k);
  }
  const entry = requestLog.get(key);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    requestLog.set(key, { count: 1, windowStart: now });
    return 0;
  }
  entry.count++;
  return entry.count > RATE_LIMIT_MAX_REQUESTS ? Math.ceil((entry.windowStart + RATE_LIMIT_WINDOW_MS - now) / 1000) : 0;
}

/* ───────────────────────── Input parsing ───────────────────────── */

/** Detects the real image type from its first bytes (never trust the declared type alone). */
function detectImageMime(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 12 && ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["mif1", "msf1", "heif"].includes(brand)) return "image/heif";
  }
  return null;
}

type ParsedInput =
  | { kind: "image"; base64: string; mimeType: string }
  | { kind: "demo"; sample: DemoSample };

type ParseResult = { ok: true; input: ParsedInput } | { ok: false; response: Response };

async function parseRequest(request: Request): Promise<ParseResult> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  const declaredLength = Number(request.headers.get("content-length") ?? "0");

  if (contentType.startsWith("multipart/form-data")) {
    if (declaredLength > MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return { ok: false, response: errorResponse(413, "file_too_large", "A imagem é maior que 4 MB. Tente tirar a foto de novo ou escolher uma imagem menor.") };
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return { ok: false, response: errorResponse(400, "invalid_request", "Não conseguimos receber o arquivo. Tente enviar de novo.") };
    }
    const image = form.get("image");
    if (!(image instanceof Blob) || image.size === 0) {
      return { ok: false, response: errorResponse(400, "missing_image", "Nenhuma imagem foi enviada. Tire uma foto ou escolha uma imagem da galeria.") };
    }
    if (image.size > MAX_UPLOAD_BYTES) {
      return { ok: false, response: errorResponse(413, "file_too_large", "A imagem é maior que 4 MB. Tente tirar a foto de novo ou escolher uma imagem menor.") };
    }
    const bytes = new Uint8Array(await image.arrayBuffer());
    const mimeType = detectImageMime(bytes);
    if (!mimeType) {
      return { ok: false, response: errorResponse(415, "unsupported_media_type", "Esse arquivo não parece ser uma foto. Envie uma imagem JPG, PNG, WEBP ou HEIC.") };
    }
    // In-memory only: the base64 string lives in this request and is discarded with it.
    return { ok: true, input: { kind: "image", base64: Buffer.from(bytes).toString("base64"), mimeType } };
  }

  if (contentType.startsWith("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return { ok: false, response: errorResponse(400, "invalid_request", "Pedido inválido. Envie uma imagem ou escolha um exemplo.") };
    }
    const demoSampleId = body && typeof body === "object" ? (body as Record<string, unknown>).demoSampleId : undefined;
    if (!isDemoSampleId(demoSampleId)) {
      return { ok: false, response: errorResponse(400, "unknown_demo_sample", "Exemplo não encontrado. Escolha um dos exemplos da tela inicial.") };
    }
    const sample = getDemoSample(demoSampleId);
    if (!sample) {
      return { ok: false, response: errorResponse(400, "unknown_demo_sample", "Exemplo não encontrado. Escolha um dos exemplos da tela inicial.") };
    }
    return { ok: true, input: { kind: "demo", sample } };
  }

  return {
    ok: false,
    response: errorResponse(415, "unsupported_media_type", "Envie a foto como multipart/form-data (campo “image”) ou um exemplo em JSON ({ demoSampleId })."),
  };
}

function asPassError(pass: 1 | 2, error: unknown): GeminiPassError {
  return error instanceof GeminiPassError ? error : new GeminiPassError(pass, "api_error");
}

/** Reason codes and HTTP status only — never document content. */
function logFailure(event: string, error: GeminiPassError): void {
  console.warn(`[analyze-document] ${event} reason=${error.reason}${error.status ? ` status=${error.status}` : ""}`);
}

function pass1ErrorResponse(error: GeminiPassError): Response {
  switch (error.reason) {
    case "quota":
      return errorResponse(429, "ai_quota_exceeded", "O limite gratuito de leituras por IA foi atingido. Tente de novo em 1 minuto ou teste um exemplo anônimo.", { "Retry-After": "60" });
    case "timeout":
      return errorResponse(504, "ai_timeout", "A leitura do documento demorou demais. Tente de novo com uma foto mais nítida.");
    case "blocked":
    case "invalid_output":
      return errorResponse(422, "ai_unreadable_document", "Não conseguimos ler este documento. Tente uma foto mais nítida, com boa luz e o papel inteiro aparecendo.");
    default:
      return errorResponse(502, "internal_error", "A leitura por IA está indisponível agora. Tente de novo em instantes ou teste um exemplo anônimo.");
  }
}

/* ───────────────────────── Handler ───────────────────────── */

export async function POST(request: Request): Promise<Response> {
  const retryAfter = rateLimitRetryAfter(clientKey(request));
  if (retryAfter > 0) {
    return errorResponse(429, "rate_limited", "Muitas análises em pouco tempo. Espere um minuto e tente de novo.", { "Retry-After": String(retryAfter) });
  }

  const parsed = await parseRequest(request);
  if (!parsed.ok) return parsed.response;
  const { input } = parsed;

  const settings = getGeminiSettings();
  const aiEnabled = isGeminiEnabled(settings);
  const notices: string[] = [];

  try {
    /* ── Pass 1: extraction ─────────────────────────────────────────── */
    let extracted: ExtractedDocument;
    let meta: Pick<PipelineMeta, "mode" | "extraction" | "demoSampleId">;

    if (input.kind === "image" && aiEnabled) {
      try {
        extracted = await extractDocumentWithGemini({ kind: "image", base64: input.base64, mimeType: input.mimeType }, settings);
      } catch (error) {
        const failure = asPassError(1, error);
        logFailure("pass1_failed", failure);
        return pass1ErrorResponse(failure);
      }
      meta = { mode: "ai", extraction: "gemini_vision", demoSampleId: null };
    } else if (input.kind === "image") {
      const fallbackSample = DEMO_SAMPLES[0];
      extracted = structuredClone(fallbackSample.extracted);
      meta = { mode: "mock", extraction: "demo_reference", demoSampleId: fallbackSample.id };
      notices.push(NOTICES.mock);
    } else if (aiEnabled) {
      meta = { mode: "demo", extraction: "gemini_text", demoSampleId: input.sample.id };
      try {
        extracted = await extractDocumentWithGemini({ kind: "text", text: input.sample.documentText }, settings);
        if (extracted.extractedClauses.length === 0) throw new GeminiPassError(1, "invalid_output");
      } catch (error) {
        logFailure("demo_pass1_fallback", asPassError(1, error));
        extracted = structuredClone(input.sample.extracted);
        meta.extraction = "demo_reference";
        notices.push(NOTICES.demoAiFallback);
      }
    } else {
      extracted = structuredClone(input.sample.extracted);
      meta = { mode: "demo", extraction: "demo_reference", demoSampleId: input.sample.id };
      notices.push(NOTICES.demoMock);
    }

    /* ── Middle: deterministic verification ─────────────────────────── */
    const [companyCheck, bcbBenchmark] = await Promise.all([
      extracted.cnpj ? fetchCompanyByCnpj(extracted.cnpj) : Promise.resolve(null),
      fetchBcbCreditCardBenchmark(),
    ]);
    const sources = matchSourcesAndComplaints(extracted, companyCheck);
    const financialMath = computeFinancialImpact(extracted, bcbBenchmark);
    const risk = computeDeterministicRisk({
      extracted,
      companyCheck,
      bcbBenchmark,
      consumerComplaints: sources.consumerComplaints,
    });

    if (companyCheck?.dataSource === "unavailable" && companyCheck.situacaoCadastral === "NÃO CONSULTADA") {
      notices.push(NOTICES.companyUnavailable);
    }
    if (bcbBenchmark.dataSource === "cached_fallback" && extracted.monthlyInterestRatePct !== null) {
      notices.push(NOTICES.bcbCached);
    }

    const verified: VerifiedAnalysisData = { extracted, companyCheck, bcbBenchmark, financialMath, risk, sources };
    const now = new Date();

    /* ── Pass 2: plain-Portuguese orientation (verified JSON only) ──── */
    let plainSummary: PlainSummary;
    let orientation: PipelineMeta["orientation"] = "deterministic";
    let aiAdjustedFields: string[] = [];

    if (aiEnabled) {
      try {
        const guarded = await generatePlainOrientationWithGemini(verified, settings, now);
        plainSummary = guarded.summary;
        aiAdjustedFields = guarded.replacedFields;
        orientation = "gemini";
        if (aiAdjustedFields.length > 0) notices.push(NOTICES.orientationAdjusted);
      } catch (error) {
        logFailure("pass2_fallback", asPassError(2, error));
        plainSummary = buildDeterministicPlainSummary(verified, now);
        notices.push(NOTICES.orientationFallback);
      }
    } else {
      plainSummary = buildDeterministicPlainSummary(verified, now);
    }

    const body: AnalyzeDocumentResponse = {
      analysisId: crypto.randomUUID(),
      processedAt: now.toISOString(),
      ephemeralNotice: EPHEMERAL_NOTICE,
      ...verified,
      plainSummary,
      meta: { ...meta, orientation, aiAdjustedFields, noticesPtBr: notices },
    };
    return Response.json(body, { status: 200, headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error(`[analyze-document] unexpected_error name=${error instanceof Error ? error.name : "unknown"}`);
    return errorResponse(500, "internal_error", "Algo deu errado na análise. Tente de novo em instantes.");
  }
}
