import type { ExtractedDocument } from "@/types/analysis";

/* ═══════════════════════════════════════════════════════════════════════
 * Built-in anonymized demo documents (1-tap testing without a paper document).
 * Each document is defined once as text blocks; the same blocks produce the
 * plain text (for live Pass 1 extraction) and the SVG "photo" preview.
 * ═══════════════════════════════════════════════════════════════════════ */

export type DemoSampleId = "demo_music_contract" | "demo_store_card" | "demo_energy_solar";

export const DEMO_SAMPLE_IDS = [
  "demo_music_contract",
  "demo_store_card",
  "demo_energy_solar",
] as const satisfies readonly DemoSampleId[];

export function isDemoSampleId(value: unknown): value is DemoSampleId {
  return typeof value === "string" && (DEMO_SAMPLE_IDS as readonly string[]).includes(value);
}

type BlockStyle = "title" | "meta" | "heading" | "body" | "small" | "promo" | "row" | "alert" | "signature";

interface DocBlock {
  style: BlockStyle;
  text: string;
  /** Yellow "marker pen" highlight, used on the clauses Lê AÍ flags. */
  highlight?: boolean;
}

interface DemoDocument {
  letterhead: string;
  letterheadSub: string;
  accent: string;
  blocks: DocBlock[];
}

export interface DemoSample {
  id: DemoSampleId;
  chipLabel: string;
  title: string;
  description: string;
  anonymizationNote: string;
  /** Shown when the demo uses a real public CNPJ that is unrelated to the fictional document. */
  cnpjNoticePtBr: string | null;
  /** Inline SVG "paper document" preview, usable directly as an <img src>. */
  previewImageDataUri: string;
  previewAltPtBr: string;
  /** Full plain text of the fictional document, for live text-based extraction. */
  documentText: string;
  /** Reference Pass 1 output, used when AI is unavailable (mock mode / no key / AI error). */
  extracted: ExtractedDocument;
}

/* ───────────────────────── SVG paper renderer ───────────────────────── */

const SVG_WIDTH = 600;
const MARGIN_X = 48;
const CONTENT_WIDTH = SVG_WIDTH - MARGIN_X * 2;

const STYLE_METRICS: Record<Exclude<BlockStyle, "signature">, {
  size: number;
  weight: 400 | 700;
  color: string;
  lineHeight: number;
  gapAfter: number;
  anchor?: "middle";
  family?: string;
}> = {
  title: { size: 18, weight: 700, color: "#0F172A", lineHeight: 24, gapAfter: 14, anchor: "middle" },
  meta: { size: 12.5, weight: 400, color: "#475569", lineHeight: 18, gapAfter: 10, family: "Arial, Helvetica, sans-serif" },
  heading: { size: 14, weight: 700, color: "#0F172A", lineHeight: 20, gapAfter: 4 },
  body: { size: 14, weight: 400, color: "#1E293B", lineHeight: 20, gapAfter: 12 },
  small: { size: 10.5, weight: 400, color: "#334155", lineHeight: 14, gapAfter: 10 },
  promo: { size: 17, weight: 700, color: "#B91C1C", lineHeight: 24, gapAfter: 12, anchor: "middle", family: "Arial, Helvetica, sans-serif" },
  row: { size: 13.5, weight: 400, color: "#0F172A", lineHeight: 22, gapAfter: 2, family: "'Courier New', monospace" },
  alert: { size: 14, weight: 700, color: "#991B1B", lineHeight: 20, gapAfter: 12 },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Greedy word wrap using an average glyph-width estimate (good enough for a preview). */
function wrapText(text: string, fontSize: number, bold: boolean, monospace: boolean): string[] {
  const glyphWidth = fontSize * (monospace ? 0.6 : bold ? 0.56 : 0.5);
  const maxChars = Math.max(10, Math.floor(CONTENT_WIDTH / glyphWidth));
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderPaperSvg(doc: DemoDocument): string {
  const parts: string[] = [];
  let y = 128;

  for (const block of doc.blocks) {
    if (block.style === "signature") {
      y += 26;
      const [left, right] = block.text.split("|");
      const colWidth = CONTENT_WIDTH / 2 - 16;
      parts.push(
        `<line x1="${MARGIN_X}" y1="${y}" x2="${MARGIN_X + colWidth}" y2="${y}" stroke="#475569"/>`,
        `<line x1="${SVG_WIDTH - MARGIN_X - colWidth}" y1="${y}" x2="${SVG_WIDTH - MARGIN_X}" y2="${y}" stroke="#475569"/>`,
        `<text x="${MARGIN_X + colWidth / 2}" y="${y + 16}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#475569">${escapeXml(left ?? "")}</text>`,
        `<text x="${SVG_WIDTH - MARGIN_X - colWidth / 2}" y="${y + 16}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" fill="#475569">${escapeXml(right ?? "")}</text>`,
      );
      y += 34;
      continue;
    }

    const m = STYLE_METRICS[block.style];
    const family = m.family ?? "Georgia, 'Times New Roman', serif";
    const lines = wrapText(block.text, m.size, m.weight === 700, block.style === "row");
    const x = m.anchor === "middle" ? SVG_WIDTH / 2 : MARGIN_X;

    if (block.style === "row") {
      parts.push(`<rect x="${MARGIN_X - 6}" y="${y - 15}" width="${CONTENT_WIDTH + 12}" height="${lines.length * m.lineHeight}" fill="#F1F5F9" stroke="#CBD5E1"/>`);
    }
    if (block.style === "alert") {
      parts.push(`<rect x="${MARGIN_X - 8}" y="${y - 16}" width="4" height="${lines.length * m.lineHeight + 2}" fill="#DC2626"/>`);
    }

    lines.forEach((line, index) => {
      const lineY = y + index * m.lineHeight;
      if (block.highlight) {
        const approxWidth = Math.min(CONTENT_WIDTH + 8, line.length * m.size * 0.52 + 8);
        parts.push(`<rect x="${x - 4}" y="${lineY - m.size + 1}" width="${approxWidth}" height="${m.size + 5}" rx="3" fill="#FDE047" opacity="0.6"/>`);
      }
      parts.push(
        `<text x="${x}" y="${lineY}"${m.anchor ? ` text-anchor="${m.anchor}"` : ""} font-family="${escapeXml(family)}" font-size="${m.size}" font-weight="${m.weight}" fill="${m.color}">${escapeXml(line)}</text>`,
      );
    });
    y += lines.length * m.lineHeight + m.gapAfter;
  }

  const height = Math.ceil(y + 56);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_WIDTH}" height="${height}" viewBox="0 0 ${SVG_WIDTH} ${height}">`,
    `<defs><linearGradient id="paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FDFBF6"/><stop offset="1" stop-color="#F3EFE4"/></linearGradient></defs>`,
    `<rect width="${SVG_WIDTH}" height="${height}" fill="url(#paper)"/>`,
    `<rect x="0" y="0" width="${SVG_WIDTH}" height="78" fill="${doc.accent}"/>`,
    `<text x="${MARGIN_X}" y="38" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="700" fill="#FFFFFF">${escapeXml(doc.letterhead)}</text>`,
    `<text x="${MARGIN_X}" y="60" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#E2E8F0">${escapeXml(doc.letterheadSub)}</text>`,
    `<text x="${SVG_WIDTH / 2}" y="${height / 2}" text-anchor="middle" transform="rotate(-28 ${SVG_WIDTH / 2} ${height / 2})" font-family="Arial, sans-serif" font-size="96" font-weight="700" fill="#0F172A" opacity="0.05">EXEMPLO</text>`,
    ...parts,
    `<line x1="${MARGIN_X}" y1="${height - 40}" x2="${SVG_WIDTH - MARGIN_X}" y2="${height - 40}" stroke="#CBD5E1"/>`,
    `<text x="${SVG_WIDTH / 2}" y="${height - 20}" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" letter-spacing="0.5" fill="#64748B">EXEMPLO ANÔNIMO — DOCUMENTO FICTÍCIO PARA DEMONSTRAÇÃO</text>`,
    `</svg>`,
  ].join("");

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function renderPlainText(doc: DemoDocument): string {
  const lines = [doc.letterhead, doc.letterheadSub, ""];
  for (const block of doc.blocks) {
    if (block.style === "signature") {
      const [left, right] = block.text.split("|");
      lines.push("", `____________________ ${left ?? ""}    ____________________ ${right ?? ""}`);
    } else {
      lines.push(block.text);
    }
  }
  lines.push("", "EXEMPLO ANÔNIMO — DOCUMENTO FICTÍCIO PARA DEMONSTRAÇÃO");
  return lines.join("\n");
}

/* ───────────────────────── Demo 1: music agency contract ───────────────────────── */

const MUSIC_Q3 =
  "O presente contrato vigorará pelo prazo de 24 (vinte e quatro) meses, com exclusividade total do ARTISTA em relação à AGÊNCIA para shows, eventos e apresentações.";
const MUSIC_Q5 =
  "O ARTISTA auxiliará na divulgação, montagem e produção de eventos de outros artistas agenciados pela AGÊNCIA, sempre que solicitado.";
const MUSIC_Q7 =
  "Não atingida a meta mínima de faturamento mensal de R$ 4.000,00, o ARTISTA pagará à AGÊNCIA a diferença apurada, limitada a R$ 20.000,00 (vinte mil reais) durante a vigência do contrato.";

const musicDocument: DemoDocument = {
  letterhead: "AGÊNCIA ESTRELA PRODUÇÕES ARTÍSTICAS (FICTÍCIA)",
  letterheadSub: "CNPJ 19.131.243/0001-97 · São Paulo – SP",
  accent: "#312E81",
  blocks: [
    { style: "title", text: "CONTRATO DE AGENCIAMENTO E REPRESENTAÇÃO ARTÍSTICA" },
    { style: "body", text: "Pelo presente instrumento particular, de um lado a AGÊNCIA acima qualificada e, de outro, o ARTISTA [nome removido], têm entre si justo e contratado o seguinte:" },
    { style: "heading", text: "CLÁUSULA 1ª — DO OBJETO" },
    { style: "body", text: "A AGÊNCIA representará o ARTISTA na negociação de shows, eventos e apresentações musicais." },
    { style: "heading", text: "CLÁUSULA 3ª — DO PRAZO E DA EXCLUSIVIDADE" },
    { style: "body", text: MUSIC_Q3, highlight: true },
    { style: "heading", text: "CLÁUSULA 4ª — DA REMUNERAÇÃO" },
    { style: "body", text: "A AGÊNCIA reterá 30% (trinta por cento) do valor bruto de cada apresentação contratada." },
    { style: "heading", text: "CLÁUSULA 5ª — DAS ATIVIDADES COMPLEMENTARES" },
    { style: "body", text: MUSIC_Q5, highlight: true },
    { style: "heading", text: "CLÁUSULA 7ª — DA META MÍNIMA" },
    { style: "body", text: MUSIC_Q7, highlight: true },
    { style: "meta", text: "São Paulo, ____ de ______________ de 20____." },
    { style: "signature", text: "AGÊNCIA|ARTISTA" },
  ],
};

const musicContract: DemoSample = {
  id: "demo_music_contract",
  chipLabel: "Contrato Musical",
  title: "Contrato de Agenciamento Musical",
  description: "Meta de faturamento com cobrança de até R$ 20.000, tarefas extras sem pagamento e prazo de 24 meses.",
  anonymizationNote:
    "Músico independente de Perus — caso ilustrativo. Agência fictícia, sem nomes de pessoas ou detalhes de contratos reais.",
  cnpjNoticePtBr:
    "O CNPJ deste exemplo é o CNPJ público usado na documentação da BrasilAPI. Ele pertence a uma organização real que não tem nenhuma relação com este contrato fictício.",
  previewImageDataUri: renderPaperSvg(musicDocument),
  previewAltPtBr:
    "Exemplo fictício de contrato de agenciamento artístico com as cláusulas 3ª, 5ª e 7ª marcadas em amarelo.",
  documentText: renderPlainText(musicDocument),
  extracted: {
    docType: "music_or_service_contract",
    documentTitle: "Contrato de Agenciamento Artístico (exemplo anônimo)",
    cnpj: "19131243000197",
    companyName: "Agência Estrela Produções Artísticas (fictícia)",
    monthlyInterestRatePct: null,
    annualFeeBrl: null,
    penaltyAmountBrl: 20000,
    contractDurationMonths: 24,
    detectedFlags: ["minimum_revenue_penalty_trap", "unpaid_extra_chores_clause", "long_exclusivity_lockin"],
    extractedClauses: [
      { clauseLabel: "Cláusula 7ª", originalQuote: MUSIC_Q7, flagCode: "minimum_revenue_penalty_trap", financialValueBrl: 20000 },
      { clauseLabel: "Cláusula 5ª", originalQuote: MUSIC_Q5, flagCode: "unpaid_extra_chores_clause", financialValueBrl: null },
      { clauseLabel: "Cláusula 3ª", originalQuote: MUSIC_Q3, flagCode: "long_exclusivity_lockin", financialValueBrl: null },
    ],
    ocrConfidenceNote: "Exemplo de demonstração com texto pré-extraído.",
  },
};

/* ───────────────────────── Demo 2: store credit card offer ───────────────────────── */

const CARD_Q_RATE = "Crédito rotativo: 18,9% a.m. | CET anual: consulte";
const CARD_Q_FEE =
  "12.4. A partir do 2º mês, será cobrada tarifa de manutenção de conta de R$ 29,90 (vinte e nove reais e noventa centavos) por mês, totalizando R$ 358,80 por ano.";
const CARD_Q_CHANGE =
  "14. A EMISSORA poderá alterar as tarifas e encargos a qualquer tempo, mediante simples comunicação na fatura.";

const cardDocument: DemoDocument = {
  letterhead: "LOJAS BAIRRO FELIZ (FICTÍCIA)",
  letterheadSub: "Cartão emitido por Financeira Exemplo S.A. (fictícia)",
  accent: "#9D174D",
  blocks: [
    { style: "title", text: "PROPOSTA DE ADESÃO — CARTÃO DE CRÉDITO BAIRRO FELIZ" },
    { style: "promo", text: "SEM ANUIDADE NO PRIMEIRO MÊS! Aprovação na hora." },
    { style: "meta", text: "Cliente: [dados removidos] · Limite pré-aprovado: R$ 1.200,00" },
    { style: "heading", text: "QUADRO RESUMO DE TAXAS" },
    { style: "row", text: CARD_Q_RATE, highlight: true },
    { style: "row", text: "Parcelamento de fatura: 12,5% a.m." },
    { style: "row", text: "Multa por atraso: 2% | Juros de mora: 1% a.m." },
    { style: "body", text: "Declaro ter lido e concordado com as condições gerais do cartão, disponíveis na loja." },
    { style: "heading", text: "CONDIÇÕES GERAIS (resumo)" },
    { style: "small", text: CARD_Q_FEE, highlight: true },
    { style: "small", text: CARD_Q_CHANGE, highlight: true },
    { style: "small", text: "15. O pagamento do valor mínimo da fatura implica a contratação automática do crédito rotativo sobre o saldo remanescente." },
    { style: "signature", text: "CLIENTE|LOJAS BAIRRO FELIZ" },
  ],
};

const storeCard: DemoSample = {
  id: "demo_store_card",
  chipLabel: "Cartão de Loja",
  title: "Proposta de Cartão de Loja",
  description: "Juros rotativos de 18,9% ao mês, CET escondido e tarifa mensal nas letras miúdas.",
  anonymizationNote:
    "Moradora de Perus — caso ilustrativo. Loja e financeira fictícias, criadas apenas para demonstração.",
  cnpjNoticePtBr: null,
  previewImageDataUri: renderPaperSvg(cardDocument),
  previewAltPtBr:
    "Exemplo fictício de proposta de cartão de loja com a taxa do rotativo e as tarifas nas letras miúdas marcadas em amarelo.",
  documentText: renderPlainText(cardDocument),
  extracted: {
    docType: "credit_card_or_loan",
    documentTitle: "Proposta de Cartão de Loja (exemplo anônimo)",
    cnpj: null,
    companyName: "Financeira Exemplo S.A. (fictícia)",
    monthlyInterestRatePct: 18.9,
    annualFeeBrl: 358.8,
    penaltyAmountBrl: null,
    contractDurationMonths: null,
    detectedFlags: ["high_credit_interest", "hidden_annual_or_admin_fee", "unclear_or_one_sided_terms"],
    extractedClauses: [
      { clauseLabel: "Quadro Resumo de Taxas", originalQuote: CARD_Q_RATE, flagCode: "high_credit_interest", financialValueBrl: null },
      { clauseLabel: "Item 12.4", originalQuote: CARD_Q_FEE, flagCode: "hidden_annual_or_admin_fee", financialValueBrl: 358.8 },
      { clauseLabel: "Item 14", originalQuote: CARD_Q_CHANGE, flagCode: "unclear_or_one_sided_terms", financialValueBrl: null },
    ],
    ocrConfidenceNote: "Exemplo de demonstração com texto pré-extraído.",
  },
};

/* ───────────────────────── Demo 3: electricity / solar notice ───────────────────────── */

const ENERGY_Q_SOLAR =
  "Em inspeção realizada na unidade consumidora, constatamos divergência de consumo após a conexão de sistema de geração solar sem solicitação de acesso aprovada pela distribuidora.";
const ENERGY_Q_TOI =
  "Foi lavrado o Termo de Ocorrência e Inspeção (TOI) nº ****** e apurado o valor de recuperação de consumo de R$ 5.870,00 (cinco mil, oitocentos e setenta reais).";
const ENERGY_Q_CUT =
  "O não pagamento no prazo de 15 (quinze) dias a contar do recebimento desta poderá resultar na suspensão do fornecimento de energia elétrica.";

const energyDocument: DemoDocument = {
  letterhead: "ENEL DISTRIBUIÇÃO SÃO PAULO",
  letterheadSub: "CNPJ 61.695.227/0001-93 · Notificação ao cliente",
  accent: "#0F766E",
  blocks: [
    { style: "title", text: "NOTIFICAÇÃO — DIVERGÊNCIA DE CONSUMO E AVISO DE SUSPENSÃO" },
    { style: "meta", text: "Instalação: ******** · Cliente: [dados removidos] · Endereço: [removido], Perus – São Paulo/SP" },
    { style: "body", text: "Prezado(a) cliente," },
    { style: "body", text: ENERGY_Q_SOLAR, highlight: true },
    { style: "body", text: ENERGY_Q_TOI, highlight: true },
    { style: "alert", text: ENERGY_Q_CUT, highlight: true },
    { style: "small", text: "Para apresentar recurso, compareça a uma agência de atendimento munido deste documento. Esta notificação não substitui a fatura mensal." },
    { style: "meta", text: "Central de Atendimento: consulte o verso da sua fatura." },
  ],
};

const energySolar: DemoSample = {
  id: "demo_energy_solar",
  chipLabel: "Aviso de Energia/Solar",
  title: "Notificação de Energia Elétrica / Energia Solar",
  description: "Divergência de consumo após instalar energia solar, TOI, cobrança de R$ 5.870 e ameaça de corte.",
  anonymizationNote:
    "Família de Perus — caso ilustrativo. Notificação fictícia, sem dados do cliente; a distribuidora real da região aparece apenas para demonstrar as consultas públicas.",
  cnpjNoticePtBr:
    "A notificação é fictícia. O CNPJ é o da distribuidora real da região, usado só para demonstrar a consulta pública à Receita Federal e ao Consumidor.gov.br.",
  previewImageDataUri: renderPaperSvg(energyDocument),
  previewAltPtBr:
    "Exemplo fictício de notificação de energia com a divergência de consumo, o TOI e o aviso de suspensão marcados em amarelo.",
  documentText: renderPlainText(energyDocument),
  extracted: {
    docType: "utility_shutoff_notice",
    documentTitle: "Notificação de divergência de consumo e aviso de corte (exemplo anônimo)",
    cnpj: "61695227000193",
    companyName: "Enel Distribuição São Paulo",
    monthlyInterestRatePct: null,
    annualFeeBrl: null,
    penaltyAmountBrl: 5870,
    contractDurationMonths: null,
    detectedFlags: ["solar_grid_connection_dispute", "power_diversion_accusation", "utility_shutoff_warning"],
    extractedClauses: [
      { clauseLabel: "Constatação da inspeção", originalQuote: ENERGY_Q_SOLAR, flagCode: "solar_grid_connection_dispute", financialValueBrl: null },
      { clauseLabel: "TOI / Recuperação de consumo", originalQuote: ENERGY_Q_TOI, flagCode: "power_diversion_accusation", financialValueBrl: 5870 },
      { clauseLabel: "Aviso de suspensão", originalQuote: ENERGY_Q_CUT, flagCode: "utility_shutoff_warning", financialValueBrl: null },
    ],
    ocrConfidenceNote: "Exemplo de demonstração com texto pré-extraído.",
  },
};

export const DEMO_SAMPLES: readonly DemoSample[] = [musicContract, storeCard, energySolar];

export function getDemoSample(id: string): DemoSample | undefined {
  return DEMO_SAMPLES.find((sample) => sample.id === id);
}
