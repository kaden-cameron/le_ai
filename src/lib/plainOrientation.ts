import localResourcesData from "@/data/local_resources.json";
import type {
  ActionStep,
  DeterministicRiskResult,
  ExtractedClause,
  FlagCode,
  GlossaryItem,
  LocalResourcesFile,
  PlainClauseExplanation,
  PlainSummary,
  VerifiedAnalysisData,
} from "@/types/analysis";
import { COMPLAINTS_DISCLAIMER_PTBR, DOC_TYPE_LABELS_PTBR, FLAG_LABELS_PTBR } from "@/types/analysis";
import { formatBrl, formatPct } from "@/lib/riskEngine";
import { getCitationsForFlag, normalizeText } from "@/lib/sourceMatcher";
import { formatCnpj } from "@/lib/externalApis";

/* ═══════════════════════════════════════════════════════════════════════
 * Plain-Portuguese orientation: deterministic builder + Pass 2 guardrails.
 *
 * 1. `buildDeterministicPlainSummary` writes the full explanation from the
 *    verified data alone (used when AI is off, fails, or is rejected).
 * 2. `guardPlainSummary` validates every field the AI returns and swaps any
 *    field that breaks a rule for the verified standard text.
 * ═══════════════════════════════════════════════════════════════════════ */

const resources = localResourcesData as LocalResourcesFile;

export const PROFESSIONAL_REFERRAL_NOTICE =
  "Esta é uma orientação informativa, não um parecer jurídico. Antes de decidir, confirme com um profissional: Defensoria Pública de SP (0800 773 4340), Procon-SP (151) ou um advogado inscrito na OAB.";

/** Verdict language Lê AÍ must never use (SPEC guardrail 2). */
export const VERDICT_PATTERNS: readonly RegExp[] = [
  /\bilegal\b/i,
  /\bilegais\b/i,
  /\bnul[ao]s?\b/i,
  /\bvai ganhar\b/i,
  /\bganhar(á)? na justiça\b/i,
  /\bé abusiv[ao]\b/i,
  /\bcom certeza\b/i,
  /\bgarantid[ao] (na|em) juízo\b/i,
];

export function containsVerdictLanguage(text: string): boolean {
  const withoutDisclaimer = text.replace(COMPLAINTS_DISCLAIMER_PTBR, "");
  return VERDICT_PATTERNS.some((pattern) => pattern.test(withoutDisclaimer));
}

/**
 * Stricter than VERDICT_PATTERNS for AI-written text: curated legal summaries may
 * describe what the law calls "obrigações abusivas", but the AI must never label
 * the user's document that way, even conditionally.
 */
const AI_ONLY_FORBIDDEN_PATTERNS: readonly RegExp[] = [/\babusiv[ao]s?\b/i];

const NUMBER_WORD =
  "(?:zero|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzent[oa]s|trezent[oa]s|quatrocent[oa]s|quinhent[oa]s|seiscent[oa]s|setecent[oa]s|oitocent[oa]s|novecent[oa]s|mil|milh(?:ão|ões))";
const SPELLED_FIGURE = new RegExp(
  `(?<![\\p{L}])${NUMBER_WORD}(?:\\s+(?:e\\s+|vírgula\\s+)?${NUMBER_WORD})*\\s+(?:reais|centavos?|por\\s+cento)(?![\\p{L}])`,
  "iu",
);

/**
 * True for money or percentages written out in words ("vinte mil reais"),
 * which the figure check cannot verify against the data.
 */
export function hasSpelledOutFigures(text: string): boolean {
  return SPELLED_FIGURE.test(text);
}

/** Every AI-written field must pass this before it reaches the user. */
export function isUnsafeAiText(text: string, allowedNumbers: readonly number[]): boolean {
  return (
    containsVerdictLanguage(text) ||
    AI_ONLY_FORBIDDEN_PATTERNS.some((pattern) => pattern.test(text)) ||
    hasSpelledOutFigures(text) ||
    hasUnverifiedFigures(text, allowedNumbers)
  );
}

/* ───────────────────────── Per-flag standard explanations ───────────────────────── */

const GLOSSARY: Record<string, string> = {
  "Cláusula penal": "Multa combinada no contrato para quem não cumprir o que prometeu.",
  "Meta mínima de faturamento": "Valor mínimo que você precisa ganhar por mês, segundo o contrato.",
  "Atividades complementares": "Tarefas extras, além do trabalho principal combinado.",
  "Remuneração": "O pagamento que você recebe pelo trabalho.",
  "Exclusividade": "Compromisso de trabalhar só com aquela empresa durante o contrato.",
  "Vigência": "O tempo que o contrato vale.",
  "Juros rotativos": "Juros cobrados quando você paga só uma parte da fatura do cartão. Costumam ser os mais caros.",
  "CET": "Custo Efetivo Total: tudo o que você paga no crédito, somando juros, tarifas e impostos.",
  "a.m.": "Abreviação de “ao mês”.",
  "Tarifa de manutenção": "Valor cobrado todo mês só para manter a conta ou o cartão ativo.",
  "Anuidade": "Valor cobrado por ano para usar o cartão.",
  "Encargos": "Cobranças extras, como juros, multas e tarifas.",
  "Solicitação de acesso": "Pedido formal à distribuidora para ligar o sistema de energia solar na rede.",
  "Geração distribuída": "Quando a casa produz a própria energia, por exemplo com placas solares.",
  "TOI": "Termo de Ocorrência e Inspeção: documento que a distribuidora preenche quando diz ter achado problema no medidor.",
  "Recuperação de consumo": "Cobrança de energia que a distribuidora diz que foi usada e não foi paga.",
  "Perícia": "Exame técnico do medidor para conferir se há defeito ou irregularidade.",
  "Suspensão do fornecimento": "Corte da energia ou da água.",
  "Aviso prévio": "Aviso feito com antecedência, antes de uma ação como o corte.",
  "Inadimplência": "Quando uma conta não é paga até o vencimento.",
  "Caução": "Dinheiro ou bem dado como garantia no aluguel.",
  "Fiador": "Pessoa que se compromete a pagar o aluguel se o inquilino não pagar.",
  "Seguro-fiança": "Seguro contratado para garantir o pagamento do aluguel.",
  "Contrato de adesão": "Contrato pronto, em que você só assina e não pode mudar as cláusulas.",
};

const glossaryItems = (...terms: string[]): GlossaryItem[] =>
  terms.filter((term) => GLOSSARY[term]).map((term) => ({ term, simpleExplanation: GLOSSARY[term] }));

interface FlagTemplate {
  plain: (clause: ExtractedClause | null) => string;
  why: string;
  glossary: GlossaryItem[];
}

const money = (clause: ExtractedClause | null) =>
  typeof clause?.financialValueBrl === "number" && clause.financialValueBrl > 0
    ? formatBrl(clause.financialValueBrl)
    : null;

const FLAG_TEMPLATES: Record<FlagCode, FlagTemplate> = {
  minimum_revenue_penalty_trap: {
    plain: (c) =>
      `Em palavras simples: se você não ganhar o valor mínimo combinado, a diferença sai do seu bolso${money(c) ? `, e isso pode chegar a ${money(c)}` : ""}.`,
    why: "Em meses com pouco trabalho, você pode terminar o mês devendo em vez de ganhando. Vale revisar com atenção antes de assinar.",
    glossary: glossaryItems("Cláusula penal", "Meta mínima de faturamento"),
  },
  unpaid_extra_chores_clause: {
    plain: () => "Em palavras simples: o contrato pede trabalhos extras, mas não diz quanto você vai receber por eles.",
    why: "Seu tempo vale dinheiro. Trabalho extra sem pagamento claro diminui o que você ganha de verdade.",
    glossary: glossaryItems("Atividades complementares", "Remuneração"),
  },
  long_exclusivity_lockin: {
    plain: () => "Em palavras simples: você fica ligado a essa empresa por muito tempo e não pode trabalhar com outras.",
    why: "Se a parceria não der certo, sair antes pode custar caro. É um ponto que merece cuidado.",
    glossary: glossaryItems("Exclusividade", "Vigência"),
  },
  high_credit_interest: {
    plain: () =>
      "Em palavras simples: os juros por mês são altos. Se você atrasar ou pagar só o mínimo da fatura, a dívida cresce rápido.",
    why: "Uma dívida pequena pode virar uma dívida grande em poucos meses e apertar o dinheiro da casa.",
    glossary: glossaryItems("Juros rotativos", "CET", "a.m."),
  },
  hidden_annual_or_admin_fee: {
    plain: (c) =>
      `Em palavras simples: existe uma tarifa escondida nas letras pequenas${money(c) ? `, que soma ${money(c)}` : ""}.`,
    why: "Mesmo usando pouco o cartão ou o serviço, essa cobrança pesa no orçamento no fim do ano.",
    glossary: glossaryItems("Tarifa de manutenção", "Anuidade"),
  },
  solar_grid_connection_dispute: {
    plain: () =>
      "Em palavras simples: a distribuidora diz que o seu sistema de energia solar foi ligado na rede sem a aprovação dela.",
    why: "Isso pode gerar cobrança extra e risco de corte. Ter energia solar é permitido, mas a ligação na rede precisa ser pedida e aprovada.",
    glossary: glossaryItems("Solicitação de acesso", "Geração distribuída"),
  },
  power_diversion_accusation: {
    plain: (c) =>
      `Em palavras simples: a distribuidora diz ter achado um problema no medidor e quer cobrar a energia que acha que não foi paga${money(c) ? `: ${money(c)}` : ""}.`,
    why: "Antes de pagar, você pode pedir cópia do TOI, acompanhar a perícia e apresentar sua defesa.",
    glossary: glossaryItems("TOI", "Recuperação de consumo", "Perícia"),
  },
  utility_shutoff_warning: {
    plain: () => "Em palavras simples: o documento avisa que a energia ou a água pode ser cortada se a conta não for paga no prazo.",
    why: "Ficar sem luz ou água afeta comida, saúde e trabalho em casa. Existem regras de aviso prévio e dias em que o corte não pode começar.",
    glossary: glossaryItems("Suspensão do fornecimento", "Aviso prévio", "Inadimplência"),
  },
  illegal_double_rental_guarantee: {
    plain: () => "Em palavras simples: o aluguel pede mais de uma garantia ao mesmo tempo, como caução e fiador.",
    why: "Isso aumenta muito o custo para entrar na casa. A Lei do Inquilinato fala em uma garantia por contrato — vale confirmar com um profissional.",
    glossary: glossaryItems("Caução", "Fiador", "Seguro-fiança"),
  },
  unclear_or_one_sided_terms: {
    plain: () =>
      "Em palavras simples: este trecho é confuso ou dá poder só para um lado, por exemplo, para mudar as regras quando quiser.",
    why: "Regras que mudam sem o seu acordo podem trazer cobranças surpresa.",
    glossary: glossaryItems("Contrato de adesão", "Encargos"),
  },
};

/** Flags whose rubric weight (or a high overall level) warrants the stronger badge. */
function statusBadgeFor(flag: FlagCode, risk: DeterministicRiskResult): PlainClauseExplanation["statusBadge"] {
  const strongFlags: FlagCode[] = [
    "minimum_revenue_penalty_trap",
    "unpaid_extra_chores_clause",
    "illegal_double_rental_guarantee",
    "utility_shutoff_warning",
    "power_diversion_accusation",
    "solar_grid_connection_dispute",
  ];
  const interestScored = flag === "high_credit_interest" && risk.breakdown.some((b) => b.ruleId === "interest_above_bcb");
  return strongFlags.includes(flag) || interestScored || risk.level === "high"
    ? "Vale revisar com atenção"
    : "Ponto de atenção";
}

/* ───────────────────────── Shared helpers ───────────────────────── */

function availableCitations(data: VerifiedAnalysisData): string[] {
  return [...data.sources.legislation, ...data.sources.officialGuidance].map((s) => s.citation);
}

function citationsForClause(flag: FlagCode, data: VerifiedAnalysisData): string[] {
  const available = new Set(availableCitations(data));
  return getCitationsForFlag(flag, data.extracted.docType).filter((c) => available.has(c));
}

/** The clauses to explain: every extracted clause, plus one entry per flag that has no clause. */
export function clausesToExplain(data: VerifiedAnalysisData): ExtractedClause[] {
  const clauses = [...data.extracted.extractedClauses];
  const covered = new Set(clauses.map((c) => c.flagCode));
  for (const flag of data.extracted.detectedFlags) {
    if (!covered.has(flag)) {
      clauses.push({ clauseLabel: FLAG_LABELS_PTBR[flag], originalQuote: "", flagCode: flag, financialValueBrl: null });
      covered.add(flag);
    }
  }
  return clauses;
}

function dedupeGlossary(items: GlossaryItem[], max: number): GlossaryItem[] {
  const seen = new Set<string>();
  const out: GlossaryItem[] = [];
  for (const item of items) {
    const key = normalizeText(item.term);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= max) break;
  }
  return out;
}

function levelPhrase(risk: DeterministicRiskResult): string {
  return risk.labelPtBr.split("—")[1]?.trim() ?? risk.labelPtBr;
}

function formatMonths(months: number): string {
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "ano" : "anos"}`;
}

/* ───────────────────────── Contact allowlist ───────────────────────── */

const OFFICIAL_CONTACTS = resources.officialChannels.items;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

function allowedPhones(): Set<string> {
  return new Set(OFFICIAL_CONTACTS.flatMap((r) => (r.phone ? [digitsOnly(r.phone)] : [])));
}

function allowedUrlHosts(data: VerifiedAnalysisData): Set<string> {
  const urls = [
    ...OFFICIAL_CONTACTS.flatMap((r) => (r.url ? [r.url] : [])),
    ...data.sources.legislation.map((s) => s.officialUrl),
    ...data.sources.officialGuidance.map((s) => s.officialUrl),
  ];
  const hosts = new Set<string>();
  for (const url of urls) {
    try {
      hosts.add(new URL(url).host);
    } catch {
      /* curated data is validated by tests; ignore malformed entries */
    }
  }
  return hosts;
}

function contactStep(id: string, title: string, description: string): ActionStep | null {
  const r = OFFICIAL_CONTACTS.find((item) => item.id === id);
  if (!r) return null;
  return { title, description, institutionName: r.name, phone: r.phone, url: r.url };
}

/* ───────────────────────── Deterministic builders ───────────────────────── */

export function buildDeterministicClauses(data: VerifiedAnalysisData): PlainClauseExplanation[] {
  return clausesToExplain(data).map((clause) => {
    const template = FLAG_TEMPLATES[clause.flagCode];
    return {
      clauseLabel: clause.clauseLabel,
      originalQuote: clause.originalQuote,
      statusBadge: statusBadgeFor(clause.flagCode, data.risk),
      plainPortuguese: template.plain(clause),
      whyItMattersForHomeOrBudget: template.why,
      relatedSourceCitations: citationsForClause(clause.flagCode, data),
      glossary: template.glossary,
    };
  });
}

export function buildDeterministicNextSteps(data: VerifiedAnalysisData): ActionStep[] {
  const { docType, detectedFlags } = data.extracted;
  const flags = new Set(detectedFlags);
  const steps: (ActionStep | null)[] = [];

  switch (docType) {
    case "credit_card_or_loan":
      steps.push(
        { title: "Peça o CET por escrito", description: "Antes de aceitar, peça o Custo Efetivo Total e a tabela de tarifas. É seu direito saber o custo completo." },
        { title: "Evite pagar só o mínimo", description: "Pagar só o mínimo leva a dívida para o rotativo, que tem os juros mais caros. Se já aconteceu, peça um parcelamento." },
        contactStep("consumidor_gov", "Registre uma reclamação online", "Se houver cobrança que você não reconhece, registre no Consumidor.gov.br. A empresa tem até 10 dias para responder."),
        contactStep("procon_sp", "Procure o Procon-SP", "O Procon orienta e ajuda a negociar de graça."),
      );
      break;
    case "electricity_or_water_bill":
    case "utility_shutoff_notice":
      steps.push(
        { title: "Não ignore o prazo", description: "Ligue para a distribuidora, explique a situação e anote o número de protocolo de cada atendimento." },
      );
      if (flags.has("power_diversion_accusation") || flags.has("solar_grid_connection_dispute")) {
        steps.push({
          title: "Peça a cópia do TOI e apresente defesa",
          description: "Guarde fotos do medidor, notas da instalação solar e todos os protocolos. Você pode acompanhar a perícia.",
        });
      }
      steps.push(
        contactStep("ouvidoria_aneel", "Se não resolver, reclame na ANEEL", "Com o protocolo da distribuidora em mãos, a Ouvidoria da ANEEL recebe sua reclamação de graça."),
        contactStep("procon_sp", "Procure o Procon-SP", "O Procon ajuda em problemas com luz e água."),
      );
      if (flags.has("power_diversion_accusation")) {
        steps.push(contactStep("defensoria_sp", "Acusação de irregularidade? Busque a Defensoria", "Se a cobrança for alta ou houver ameaça de processo, a Defensoria pode orientar de graça."));
      }
      break;
    case "rental_contract":
      steps.push(
        { title: "Pergunte qual garantia será usada", description: "Peça que o contrato indique só uma garantia: caução, fiador, seguro-fiança ou outra." },
        contactStep("defensoria_sp", "Procure a Defensoria Pública", "Questões de moradia e aluguel são atendidas de graça pela Defensoria."),
      );
      break;
    default:
      steps.push(
        { title: "Não assine com pressa", description: "Peça uma cópia e leve o documento para casa. Você tem direito de ler com calma." },
        { title: "Peça explicação das cláusulas marcadas", description: "Pergunte, de preferência por escrito, o que cada ponto marcado significa e se pode ser mudado." },
        contactStep("defensoria_sp", "Procure orientação gratuita", "A Defensoria Pública atende de graça quem está dentro dos critérios de renda."),
      );
  }

  if (data.companyCheck && data.companyCheck.dataSource !== "unavailable" && data.companyCheck.situacaoCadastral !== "ATIVA") {
    steps.unshift({
      title: "Confira a empresa antes de pagar",
      description: `Na Receita Federal, a empresa aparece como ${data.companyCheck.situacaoCadastral}. Confirme os dados antes de pagar ou assinar.`,
    });
  }

  return steps.filter((step): step is ActionStep => step !== null);
}

export function buildDeterministicHeadline(data: VerifiedAnalysisData): string {
  const count = clausesToExplain(data).length;
  const { docType } = data.extracted;
  if (count === 0) return "Não encontramos pontos de atenção claros neste documento";
  if (docType === "utility_shutoff_notice" || docType === "electricity_or_water_bill") {
    return "Aviso sobre sua energia ou água: conheça seus direitos antes de pagar";
  }
  const noun = count === 1 ? "ponto merece" : "pontos merecem";
  return data.risk.level === "high"
    ? `${count} ${noun} revisão com atenção antes de assinar`
    : `${count} ${noun} atenção neste documento`;
}

export function buildDeterministicOverview(data: VerifiedAnalysisData): string {
  const { extracted, companyCheck, risk, sources } = data;
  const parts: string[] = [];

  parts.push(
    `Lemos o documento “${extracted.documentTitle}”${extracted.companyName ? `, de ${extracted.companyName}` : ""}.`,
  );
  parts.push(`Nossa avaliação deu ${risk.score} de 100 pontos: ${levelPhrase(risk).toLowerCase()}.`);

  if (companyCheck && companyCheck.dataSource !== "unavailable") {
    const age = companyCheck.companyAgeMonths !== null ? `, aberta há ${formatMonths(companyCheck.companyAgeMonths)}` : "";
    parts.push(`Na Receita Federal, a empresa ${companyCheck.razaoSocial} aparece como ${companyCheck.situacaoCadastral}${age}.`);
  } else if (companyCheck) {
    parts.push("Não conseguimos confirmar a empresa na Receita Federal agora.");
  }

  if (sources.consumerComplaints) {
    parts.push(
      `No Consumidor.gov.br, ${sources.consumerComplaints.companyMatched} resolveu ${formatPct(sources.consumerComplaints.resolutionRatePct)} das reclamações — isso mostra o atendimento, não prova irregularidade.`,
    );
  }

  parts.push("Abaixo, cada ponto está explicado em palavras simples, com as fontes oficiais.");
  return parts.join(" ");
}

export function buildCopyableCaseSummary(data: VerifiedAnalysisData, now: Date = new Date()): string {
  const { extracted, companyCheck, bcbBenchmark, sources } = data;
  const date = now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const lines: string[] = [
    "RESUMO PARA ATENDIMENTO — Lê AÍ (orientação informativa)",
    `Data: ${date}`,
    "",
    `Documento: ${extracted.documentTitle} (${DOC_TYPE_LABELS_PTBR[extracted.docType]})`,
    `Empresa: ${extracted.companyName ?? "não identificada no documento"}${extracted.cnpj ? ` — CNPJ ${formatCnpj(extracted.cnpj)}` : ""}`,
  ];

  if (companyCheck && companyCheck.dataSource !== "unavailable") {
    lines.push(`Situação na Receita Federal: ${companyCheck.situacaoCadastral} (${companyCheck.razaoSocial})`);
  }

  const values: string[] = [];
  if (typeof extracted.monthlyInterestRatePct === "number") {
    const avg = bcbBenchmark ? ` (média do Banco Central: ${formatPct(bcbBenchmark.monthlyAvgRatePct)} ao mês)` : "";
    values.push(`- Juros: ${formatPct(extracted.monthlyInterestRatePct)} ao mês${avg}`);
  }
  if (typeof extracted.annualFeeBrl === "number") values.push(`- Tarifas/anuidade: ${formatBrl(extracted.annualFeeBrl)} por ano`);
  if (typeof extracted.penaltyAmountBrl === "number") values.push(`- Multa ou cobrança citada: ${formatBrl(extracted.penaltyAmountBrl)}`);
  if (typeof extracted.contractDurationMonths === "number") values.push(`- Prazo: ${extracted.contractDurationMonths} meses`);
  if (values.length > 0) lines.push("", "Valores encontrados no documento:", ...values);

  const clauses = clausesToExplain(data);
  if (clauses.length > 0) {
    lines.push("", "Pontos que gostaria de esclarecer:");
    clauses.forEach((clause, index) => {
      lines.push(`${index + 1}. ${clause.clauseLabel}${clause.originalQuote ? `: "${clause.originalQuote}"` : ""}`);
    });
  }

  const citations = availableCitations(data).filter((c) => sources.legislation.some((s) => s.citation === c));
  if (citations.length > 0) {
    lines.push("", "Legislação consultada:", ...citations.map((c) => `- ${c}`));
  }

  lines.push(
    "",
    "Pedido: gostaria de orientação sobre esses pontos e sobre os meus direitos.",
    "",
    "(Resumo gerado pelo Lê AÍ, ferramenta informativa que não substitui orientação jurídica. Dados pessoais foram omitidos.)",
  );
  return lines.join("\n");
}

/**
 * Makes text friendly for pt-BR speech synthesis: no markdown, no "R$",
 * percentages and legal abbreviations spelled out, no URLs.
 */
export function toSpeakable(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>|~]+/g, "")
    .replace(/R\$\s?(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})\b/g, (_m, reais: string, cents: string) =>
      cents === "00" ? `${reais} reais` : `${reais} reais e ${Number(cents)} centavos`,
    )
    .replace(/R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)/g, "$1 reais")
    .replace(/(\d+(?:,\d+)?)\s?%/g, "$1 por cento")
    .replace(/\ba\.m\./gi, "ao mês")
    .replace(/\ba\.a\./gi, "ao ano")
    .replace(/\bArts?\.\s?/g, (m) => (m.startsWith("Arts") ? "artigos " : "artigo "))
    .replace(/\bnº\s?/gi, "número ")
    .replace(/§§?\s?/g, "parágrafo ")
    .replace(/\bCET\b/g, "C E T")
    .replace(/\bTOI\b/g, "T O I")
    .replace(/\bCNPJ\b/g, "C N P J")
    .replace(/[“”"]/g, "")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDeterministicSpokenScript(data: VerifiedAnalysisData, clauses: PlainClauseExplanation[]): string {
  const docLabel = DOC_TYPE_LABELS_PTBR[data.extracted.docType].toLowerCase();
  const highlights = clauses.slice(0, 2).map((c) => c.plainPortuguese.replace(/^Em palavras simples:\s*/i, ""));
  const parts = [
    "Olá! Aqui é o Lê AÍ.",
    `Este documento parece ser: ${docLabel}.`,
    `Nossa avaliação deu ${data.risk.score} de 100. ${levelPhrase(data.risk)}.`,
    ...highlights.map((h, i) => `${i === 0 ? "Primeiro ponto" : "Outro ponto"}: ${h}`),
    data.financialMath.plainMathHighlights[0] ?? "",
    "Lembre-se: isto é uma orientação, não um parecer jurídico. Se precisar, ligue para o Procon, no 151, ou procure a Defensoria Pública.",
  ];
  return toSpeakable(parts.filter(Boolean).join(" "));
}

export function buildDeterministicPlainSummary(data: VerifiedAnalysisData, now: Date = new Date()): PlainSummary {
  const clauses = buildDeterministicClauses(data);
  return {
    headline: buildDeterministicHeadline(data),
    overviewPtBr: buildDeterministicOverview(data),
    spokenScriptPtBr: buildDeterministicSpokenScript(data, clauses),
    clauses,
    globalGlossary: dedupeGlossary(clauses.flatMap((c) => c.glossary), 8),
    nextSteps: buildDeterministicNextSteps(data),
    copyableCaseSummaryPtBr: buildCopyableCaseSummary(data, now),
    professionalReferralNotice: PROFESSIONAL_REFERRAL_NOTICE,
  };
}

/* ───────────────────────── Anti-hallucination: figures ───────────────────────── */

const NUMBER_TOKEN = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g;

function parseNumberToken(token: string): number {
  if (token.includes(",")) return Number(token.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(token)) return Number(token.replace(/\./g, ""));
  return Number(token);
}

/** Every number present anywhere in the verified data (JSON numbers and pt-BR formatted text). */
export function collectAllowedNumbers(data: VerifiedAnalysisData): number[] {
  const text = JSON.stringify(data);
  const values = new Set<number>();
  for (const token of text.match(NUMBER_TOKEN) ?? []) {
    const value = parseNumberToken(token);
    if (Number.isFinite(value)) values.add(value);
  }
  return [...values];
}

/**
 * True if the text states a money amount ("R$ …") or a percentage that does
 * not appear in the verified data (allowing for rounding).
 */
export function hasUnverifiedFigures(text: string, allowed: readonly number[]): boolean {
  const figures = [
    ...[...text.matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g)].map((m) => m[1]),
    ...[...text.matchAll(/(\d+(?:[.,]\d+)?)\s?%/g)].map((m) => m[1]),
  ].map(parseNumberToken);

  return figures.some(
    (figure) =>
      !allowed.some(
        (a) =>
          Math.abs(a - figure) < 0.011 ||
          Math.round(a) === figure ||
          Math.round(a * 10) / 10 === figure,
      ),
  );
}

/* ───────────────────────── Pass 2 guard ───────────────────────── */

export interface GuardResult {
  summary: PlainSummary;
  /** Field paths where AI output was replaced by verified standard text. */
  replacedFields: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
}

/**
 * Validates the raw Pass 2 output field by field. Any field that is missing,
 * malformed, uses verdict language, or states figures not in the verified
 * data is replaced by the deterministic standard text. Quotes, badges and
 * citations are always anchored to verified data.
 */
export function guardPlainSummary(raw: unknown, data: VerifiedAnalysisData, now: Date = new Date()): GuardResult {
  const fallback = buildDeterministicPlainSummary(data, now);
  const replaced: string[] = [];
  const allowedNumbers = collectAllowedNumbers(data);
  const ai = asRecord(raw) ?? {};

  const safeText = (value: unknown, path: string, maxLength: number, minLength = 1): string | null => {
    const text = cleanString(value, maxLength);
    if (!text || text.length < minLength || isUnsafeAiText(text, allowedNumbers)) {
      replaced.push(path);
      return null;
    }
    return text;
  };

  const headline = safeText(ai.headline, "headline", 160, 8) ?? fallback.headline;
  const overviewPtBr = safeText(ai.overviewPtBr, "overviewPtBr", 1200, 40) ?? fallback.overviewPtBr;

  const spokenRaw = typeof ai.spokenScriptPtBr === "string" ? ai.spokenScriptPtBr : null;
  const spoken = safeText(spokenRaw, "spokenScriptPtBr", 1600, 80);
  const spokenScriptPtBr = spoken ? toSpeakable(spoken) : fallback.spokenScriptPtBr;

  const copyableRaw = typeof ai.copyableCaseSummaryPtBr === "string" ? ai.copyableCaseSummaryPtBr.trim() : "";
  // Verbatim quotes may legitimately spell amounts out ("R$ 29,90 (vinte e nove reais…)").
  const copyableWithoutQuotes = data.extracted.extractedClauses.reduce(
    (text, clause) => text.split(clause.originalQuote).join(" "),
    copyableRaw,
  );
  const copyableOk =
    copyableRaw.length >= 80 && copyableRaw.length <= 4000 && !isUnsafeAiText(copyableWithoutQuotes, allowedNumbers);
  if (!copyableOk) replaced.push("copyableCaseSummaryPtBr");
  const copyableCaseSummaryPtBr = copyableOk ? copyableRaw : fallback.copyableCaseSummaryPtBr;

  const referralRaw = cleanString(ai.professionalReferralNotice, 600);
  const referralOk =
    referralRaw !== null && /defensoria|procon|advogad/i.test(referralRaw) && !isUnsafeAiText(referralRaw, allowedNumbers);
  if (!referralOk) replaced.push("professionalReferralNotice");
  const professionalReferralNotice = referralOk ? referralRaw : PROFESSIONAL_REFERRAL_NOTICE;

  // Clauses: one per verified clause, in extraction order. Quote and badge are never taken from the AI.
  const aiClauses = Array.isArray(ai.clauses) ? ai.clauses.map(asRecord) : [];
  const allowedCitations = availableCitations(data);
  const clauses = fallback.clauses.map((base, index) => {
    const byLabel = aiClauses.find((c) => c && normalizeText(String(c.clauseLabel ?? "")) === normalizeText(base.clauseLabel));
    const candidate = byLabel ?? aiClauses[index] ?? null;
    const path = `clauses[${index}]`;
    if (!candidate) {
      replaced.push(path);
      return base;
    }

    let plain = safeText(candidate.plainPortuguese, `${path}.plainPortuguese`, 900, 20);
    if (plain && !/^em palavras simples/i.test(plain)) plain = `Em palavras simples: ${plain}`;
    const why = safeText(candidate.whyItMattersForHomeOrBudget, `${path}.whyItMattersForHomeOrBudget`, 700, 15);

    const aiCitations = Array.isArray(candidate.relatedSourceCitations) ? candidate.relatedSourceCitations : [];
    const matchedCitations = aiCitations
      .filter((c): c is string => typeof c === "string")
      .map((c) => {
        const n = normalizeText(c);
        return allowedCitations.find((a) => {
          const na = normalizeText(a);
          return na === n || (n.length >= 6 && (na.includes(n) || n.includes(na)));
        });
      })
      .filter((c): c is string => Boolean(c));
    const citations = [...new Set([...matchedCitations, ...base.relatedSourceCitations])];

    const aiGlossary = Array.isArray(candidate.glossary) ? candidate.glossary : [];
    const glossary = aiGlossary
      .map(asRecord)
      .map((g) => ({ term: cleanString(g?.term, 60), simpleExplanation: cleanString(g?.simpleExplanation, 320) }))
      .filter(
        (g): g is GlossaryItem =>
          g.term !== null &&
          g.simpleExplanation !== null &&
          !isUnsafeAiText(`${g.term} ${g.simpleExplanation}`, allowedNumbers),
      );

    return {
      clauseLabel: base.clauseLabel,
      originalQuote: base.originalQuote,
      statusBadge: base.statusBadge,
      plainPortuguese: plain ?? base.plainPortuguese,
      whyItMattersForHomeOrBudget: why ?? base.whyItMattersForHomeOrBudget,
      relatedSourceCitations: citations,
      glossary: dedupeGlossary(glossary.length > 0 ? glossary : base.glossary, 6),
    };
  });

  const aiGlobalGlossary = (Array.isArray(ai.globalGlossary) ? ai.globalGlossary : [])
    .map(asRecord)
    .map((g) => ({ term: cleanString(g?.term, 60), simpleExplanation: cleanString(g?.simpleExplanation, 320) }))
    .filter(
      (g): g is GlossaryItem =>
        g.term !== null &&
        g.simpleExplanation !== null &&
        !isUnsafeAiText(`${g.term} ${g.simpleExplanation}`, allowedNumbers),
    );
  const globalGlossary = dedupeGlossary([...aiGlobalGlossary, ...clauses.flatMap((c) => c.glossary)], 10);

  // Next steps: keep valid AI steps, strip any contact not in the official allowlist, always keep a referral.
  const phones = allowedPhones();
  const hosts = allowedUrlHosts(data);
  const aiSteps = (Array.isArray(ai.nextSteps) ? ai.nextSteps : []).map(asRecord).flatMap((step, index): ActionStep[] => {
    if (!step) return [];
    const title = safeText(step.title, `nextSteps[${index}].title`, 120, 3);
    const description = safeText(step.description, `nextSteps[${index}].description`, 600, 10);
    if (!title || !description) return [];
    const out: ActionStep = { title, description };
    const institution = cleanString(step.institutionName, 120);
    if (institution) out.institutionName = institution;
    const phone = cleanString(step.phone, 30);
    if (phone && phones.has(digitsOnly(phone))) out.phone = phone;
    const url = cleanString(step.url, 300);
    if (url) {
      try {
        if (new URL(url).protocol === "https:" && hosts.has(new URL(url).host)) out.url = url;
      } catch {
        /* drop invalid URL */
      }
    }
    return [out];
  });

  let nextSteps = aiSteps.slice(0, 6);
  if (nextSteps.length === 0) {
    replaced.push("nextSteps");
    nextSteps = fallback.nextSteps;
  } else {
    const referralPhones = new Set(["0800 773 4340", "151"].map(digitsOnly));
    const hasReferral = nextSteps.some((s) => s.phone && referralPhones.has(digitsOnly(s.phone)));
    if (!hasReferral) {
      const referral = fallback.nextSteps.filter((s) => s.phone && referralPhones.has(digitsOnly(s.phone)));
      nextSteps = [...nextSteps.slice(0, 6 - referral.length), ...referral];
    }
  }

  return {
    summary: {
      headline,
      overviewPtBr,
      spokenScriptPtBr,
      clauses,
      globalGlossary,
      nextSteps,
      copyableCaseSummaryPtBr,
      professionalReferralNotice,
    },
    replacedFields: [...new Set(replaced)],
  };
}

export const FLAG_TEMPLATE_FLAGS = Object.keys(FLAG_TEMPLATES) as FlagCode[];
