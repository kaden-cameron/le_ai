import { describe, expect, it } from "vitest";
import {
  buildCopyableCaseSummary,
  buildDeterministicPlainSummary,
  collectAllowedNumbers,
  containsVerdictLanguage,
  FLAG_TEMPLATE_FLAGS,
  guardPlainSummary,
  hasSpelledOutFigures,
  hasUnverifiedFigures,
  PROFESSIONAL_REFERRAL_NOTICE,
  toSpeakable,
} from "@/lib/plainOrientation";
import { DEMO_SAMPLES, getDemoSample } from "@/data/demo_samples";
import { matchSourcesAndComplaints } from "@/lib/sourceMatcher";
import { computeDeterministicRisk, computeFinancialImpact } from "@/lib/riskEngine";
import { BCB_FALLBACK } from "@/lib/externalApis";
import type { DemoSampleId } from "@/data/demo_samples";
import type { VerifiedAnalysisData } from "@/types/analysis";
import { COMPLAINTS_DISCLAIMER_PTBR, FLAG_CODES } from "@/types/analysis";
import { makeCompany } from "./helpers";

const NOW = new Date("2026-12-18T15:00:00.000Z");

function verifiedFor(id: DemoSampleId): VerifiedAnalysisData {
  const extracted = getDemoSample(id)!.extracted;
  const companyCheck = extracted.cnpj ? makeCompany({ cnpj: extracted.cnpj, razaoSocial: "EMPRESA VERIFICADA S.A." }) : null;
  const sources = matchSourcesAndComplaints(extracted, companyCheck);
  return {
    extracted,
    companyCheck,
    bcbBenchmark: BCB_FALLBACK,
    financialMath: computeFinancialImpact(extracted, BCB_FALLBACK),
    risk: computeDeterministicRisk({ extracted, companyCheck, bcbBenchmark: BCB_FALLBACK, consumerComplaints: sources.consumerComplaints }),
    sources,
  };
}

const REFERRAL_PHONES = ["0800 773 4340", "151"];

describe("verdict detection", () => {
  it("flags verdict language but allows the mandatory complaints disclaimer", () => {
    expect(containsVerdictLanguage("Esta cláusula é ilegal.")).toBe(true);
    expect(containsVerdictLanguage("O contrato é nulo.")).toBe(true);
    expect(containsVerdictLanguage("Você vai ganhar na justiça.")).toBe(true);
    expect(containsVerdictLanguage(COMPLAINTS_DISCLAIMER_PTBR)).toBe(false);
    expect(containsVerdictLanguage("Vale revisar com atenção.")).toBe(false);
  });
});

describe("figure verification", () => {
  const allowed = [20000, 1412.74, 18.9, 14.5, 833.33];

  it("accepts figures present in the data, including rounding", () => {
    expect(hasUnverifiedFigures("A multa é de R$ 20.000,00.", allowed)).toBe(false);
    expect(hasUnverifiedFigures("Vira R$ 1.412,74 ou cerca de R$ 1.413.", allowed)).toBe(false);
    expect(hasUnverifiedFigures("Juros de 18,9% contra 14,5%.", allowed)).toBe(false);
    expect(hasUnverifiedFigures("Sem números aqui.", allowed)).toBe(false);
  });

  it("rejects invented money and percentages", () => {
    expect(hasUnverifiedFigures("A multa pode chegar a R$ 50.000,00.", allowed)).toBe(true);
    expect(hasUnverifiedFigures("Juros de 25% ao mês.", allowed)).toBe(true);
  });

  it("collects numbers from JSON values and pt-BR text", () => {
    const numbers = collectAllowedNumbers(verifiedFor("demo_store_card"));
    expect(numbers).toEqual(expect.arrayContaining([18.9, 358.8, 14.5, 1412.74]));
  });
});

describe("toSpeakable", () => {
  it("removes symbols and spells out money, percentages and abbreviations", () => {
    expect(toSpeakable("**Atenção**: multa de R$ 20.000,00 e tarifa de R$ 29,90.")).toBe(
      "Atenção: multa de 20.000 reais e tarifa de 29 reais e 90 centavos.",
    );
    expect(toSpeakable("Juros de 18,9% a.m. — veja o Art. 52 e o CET.")).toBe(
      "Juros de 18,9 por cento ao mês, veja o artigo 52 e o C E T.",
    );
    expect(toSpeakable("Mais em https://www.procon.sp.gov.br hoje")).toBe("Mais em hoje");
  });
});

describe("deterministic plain summary", () => {
  it("has a standard explanation for every flag", () => {
    expect(new Set(FLAG_TEMPLATE_FLAGS)).toEqual(new Set(FLAG_CODES));
  });

  it.each(DEMO_SAMPLES.map((d) => [d.id] as const))("%s: is complete, anchored and guardrail-safe", (id) => {
    const data = verifiedFor(id);
    const summary = buildDeterministicPlainSummary(data, NOW);
    const allCitations = [...data.sources.legislation, ...data.sources.officialGuidance].map((s) => s.citation);

    expect(summary.clauses.map((c) => c.originalQuote)).toEqual(data.extracted.extractedClauses.map((c) => c.originalQuote));
    for (const clause of summary.clauses) {
      expect(clause.plainPortuguese.startsWith("Em palavras simples:")).toBe(true);
      expect(["Vale revisar com atenção", "Ponto de atenção"]).toContain(clause.statusBadge);
      expect(clause.relatedSourceCitations.length).toBeGreaterThan(0);
      clause.relatedSourceCitations.forEach((c) => expect(allCitations).toContain(c));
      expect(clause.glossary.length).toBeGreaterThan(0);
    }

    const allText = JSON.stringify(summary);
    expect(containsVerdictLanguage(allText)).toBe(false);
    expect(hasUnverifiedFigures(allText, collectAllowedNumbers(data))).toBe(false);

    expect(summary.nextSteps.some((s) => s.phone && REFERRAL_PHONES.includes(s.phone))).toBe(true);
    expect(summary.professionalReferralNotice).toBe(PROFESSIONAL_REFERRAL_NOTICE);
    expect(summary.spokenScriptPtBr).not.toMatch(/R\$|%|\*|#|https?:/);
    const words = summary.spokenScriptPtBr.split(/\s+/).length;
    expect(words).toBeGreaterThan(40);
    expect(words).toBeLessThan(160);
    expect(summary.globalGlossary.length).toBeGreaterThan(0);
  });

  it("writes a copyable summary with document facts, quotes and sources but no personal data", () => {
    const data = verifiedFor("demo_music_contract");
    const text = buildCopyableCaseSummary(data, NOW);
    expect(text).toContain("Data: 18/12/2026");
    expect(text).toContain("CNPJ 19.131.243/0001-97");
    expect(text).toContain("R$ 20.000,00");
    expect(text).toContain(data.extracted.extractedClauses[0].originalQuote);
    expect(text).toContain("Código Civil (Lei 10.406/2002), Art. 413");
    expect(text).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
  });

  it("starts the next steps with a company warning when the Receita Federal status is not ATIVA", () => {
    const data = verifiedFor("demo_music_contract");
    data.companyCheck = makeCompany({ situacaoCadastral: "BAIXADA" });
    expect(buildDeterministicPlainSummary(data, NOW).nextSteps[0].title).toMatch(/Confira a empresa/);
  });
});

describe("guardPlainSummary", () => {
  const data = verifiedFor("demo_store_card");
  const base = buildDeterministicPlainSummary(data, NOW);

  it("accepts well-behaved AI output without replacing anything", () => {
    const ai = {
      ...base,
      headline: "Cartão com juros altos: vale revisar antes de aceitar",
      clauses: base.clauses.map((c) => ({ ...c, plainPortuguese: `${c.plainPortuguese} Vale conferir.` })),
    };
    const { summary, replacedFields } = guardPlainSummary(ai, data, NOW);
    expect(replacedFields).toEqual([]);
    expect(summary.headline).toBe(ai.headline);
    expect(summary.clauses[0].plainPortuguese).toContain("Vale conferir.");
  });

  it("replaces fields with verdicts or invented figures", () => {
    const ai = {
      ...base,
      headline: "Este contrato é ilegal",
      overviewPtBr: "A dívida pode virar R$ 9.999,00 em pouco tempo, segundo nossas contas detalhadas aqui.",
      clauses: base.clauses.map((c, i) => (i === 0 ? { ...c, plainPortuguese: "Em palavras simples: essa cláusula é nula." } : c)),
    };
    const { summary, replacedFields } = guardPlainSummary(ai, data, NOW);
    expect(replacedFields).toEqual(expect.arrayContaining(["headline", "overviewPtBr", "clauses[0].plainPortuguese"]));
    expect(summary.headline).toBe(base.headline);
    expect(summary.overviewPtBr).toBe(base.overviewPtBr);
    expect(summary.clauses[0].plainPortuguese).toBe(base.clauses[0].plainPortuguese);
  });

  it("never lets the AI change quotes or badges, and drops citations not in sources", () => {
    const ai = {
      ...base,
      clauses: base.clauses.map((c) => ({
        ...c,
        originalQuote: "Texto inventado",
        statusBadge: "Ilegal",
        relatedSourceCitations: ["Lei 99.999/2099, Art. 1", ...c.relatedSourceCitations],
      })),
    };
    const { summary } = guardPlainSummary(ai, data, NOW);
    summary.clauses.forEach((clause, i) => {
      expect(clause.originalQuote).toBe(data.extracted.extractedClauses[i].originalQuote);
      expect(clause.statusBadge).toBe(base.clauses[i].statusBadge);
      expect(clause.relatedSourceCitations.join(" ")).not.toContain("99.999");
    });
  });

  it("adds the 'Em palavras simples' opener when the AI forgets it", () => {
    const ai = { ...base, clauses: base.clauses.map((c) => ({ ...c, plainPortuguese: "Os juros por mês são altos e a dívida cresce." })) };
    expect(guardPlainSummary(ai, data, NOW).summary.clauses[0].plainPortuguese).toBe(
      "Em palavras simples: Os juros por mês são altos e a dívida cresce.",
    );
  });

  it("rejects figures written out in words, which cannot be verified", () => {
    expect(hasSpelledOutFigures("taxa de dezoito vírgula nove por cento ao mês")).toBe(true);
    expect(hasSpelledOutFigures("cobrança de vinte e nove reais e noventa centavos")).toBe(true);
    expect(hasSpelledOutFigures("uma multa de cinquenta mil reais")).toBe(true);
    expect(hasSpelledOutFigures("Leia com calma por uns dias antes de decidir.")).toBe(false);
    expect(hasSpelledOutFigures("Vale revisar com atenção um real problema.")).toBe(false);

    const ai = {
      ...base,
      overviewPtBr: "A proposta tem juros de dezoito vírgula nove por cento ao mês e uma tarifa escondida nas regras do cartão.",
    };
    const { summary, replacedFields } = guardPlainSummary(ai, data, NOW);
    expect(replacedFields).toContain("overviewPtBr");
    expect(summary.overviewPtBr).toBe(base.overviewPtBr);
  });

  it("rejects 'abusivo' in AI text, even in a conditional sentence", () => {
    const ai = {
      ...base,
      nextSteps: [
        { title: "Buscar o Procon-SP", description: "Caso encontre cobranças abusivas, procure o atendimento do Procon.", phone: "151" },
        ...base.nextSteps,
      ],
    };
    const { summary, replacedFields } = guardPlainSummary(ai, data, NOW);
    expect(replacedFields).toContain("nextSteps[0].description");
    expect(JSON.stringify(summary)).not.toMatch(/abusiv/i);
  });

  it("allows spelled-out amounts inside verbatim quotes in the copyable summary", () => {
    const quote = data.extracted.extractedClauses.find((c) => /vinte e nove reais/.test(c.originalQuote));
    expect(quote).toBeDefined();
    const copyable = `Resumo para o Procon-SP.\nTrecho que preocupa: "${quote!.originalQuote}"\nPeço orientação sobre esta tarifa.`;
    const { summary, replacedFields } = guardPlainSummary({ ...base, copyableCaseSummaryPtBr: copyable }, data, NOW);
    expect(replacedFields).not.toContain("copyableCaseSummaryPtBr");
    expect(summary.copyableCaseSummaryPtBr).toBe(copyable);
  });

  it("strips contacts outside the official allowlist and keeps a free referral", () => {
    const ai = {
      ...base,
      nextSteps: [
        { title: "Ligue para nosso parceiro", description: "Um advogado particular resolve rápido.", phone: "(11) 99999-0000", url: "https://golpe.example.com" },
      ],
    };
    const { summary } = guardPlainSummary(ai, data, NOW);
    expect(summary.nextSteps[0].phone).toBeUndefined();
    expect(summary.nextSteps[0].url).toBeUndefined();
    expect(summary.nextSteps.some((s) => s.phone && REFERRAL_PHONES.includes(s.phone))).toBe(true);
  });

  it("keeps official contacts the AI got right", () => {
    const ai = {
      ...base,
      nextSteps: [{ title: "Procure o Procon", description: "Ligue para o Procon-SP e explique o caso.", phone: "151", url: "https://www.procon.sp.gov.br" }],
    };
    const { summary } = guardPlainSummary(ai, data, NOW);
    expect(summary.nextSteps[0]).toMatchObject({ phone: "151", url: "https://www.procon.sp.gov.br" });
  });

  it("falls back completely on garbage and makes speech output safe", () => {
    for (const garbage of [null, "texto", 42, [], { clauses: "x" }]) {
      const { summary, replacedFields } = guardPlainSummary(garbage, data, NOW);
      expect(summary).toEqual(base);
      expect(replacedFields.length).toBeGreaterThan(5);
    }
    const spoken = guardPlainSummary(
      { ...base, spokenScriptPtBr: `**Olá!** A tarifa é R$ 358,80 por ano e os juros 18,9% a.m. ${"Fique atento. ".repeat(10)}` },
      data,
      NOW,
    ).summary.spokenScriptPtBr;
    expect(spoken).not.toMatch(/R\$|%|\*/);
    expect(spoken).toContain("358 reais e 80 centavos");
  });

  it("uses the deterministic referral notice when the AI omits help channels", () => {
    const { summary, replacedFields } = guardPlainSummary({ ...base, professionalReferralNotice: "Boa sorte!" }, data, NOW);
    expect(summary.professionalReferralNotice).toBe(PROFESSIONAL_REFERRAL_NOTICE);
    expect(replacedFields).toContain("professionalReferralNotice");
  });
});
