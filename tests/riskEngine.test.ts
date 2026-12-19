import { describe, expect, it } from "vitest";
import {
  computeDeterministicRisk,
  computeFinancialImpact,
  formatBrl,
  RISK_LEVEL_LABELS,
  RISK_RUBRIC,
  scoreToLevel,
} from "@/lib/riskEngine";
import { BCB_FALLBACK } from "@/lib/externalApis";
import type { BcbBenchmark, ComplaintStats, FlagCode } from "@/types/analysis";
import { COMPLAINTS_DISCLAIMER_PTBR } from "@/types/analysis";
import { makeCompany, makeDoc } from "./helpers";

const BCB: BcbBenchmark = { seriesCode: "25477", monthlyAvgRatePct: 14.5, referenceDate: "2026-10-01", dataSource: "live_bcb_sgs" };

function complaints(resolutionRatePct: number): ComplaintStats {
  return {
    companyMatched: "Empresa X",
    sourceName: "Consumidor.gov.br (Dados Abertos)",
    snapshotPeriod: "Dados Abertos Consumidor.gov.br (2024)",
    totalComplaints: 100,
    resolutionRatePct,
    avgResponseDays: 7,
    satisfactionScoreOutOf5: 3,
    legalDisclaimer: COMPLAINTS_DISCLAIMER_PTBR,
  };
}

function riskFor(flags: FlagCode[], extra: Parameters<typeof makeDoc>[0] = {}) {
  return computeDeterministicRisk({
    extracted: makeDoc({ detectedFlags: flags, ...extra }),
    companyCheck: null,
    bcbBenchmark: BCB,
    consumerComplaints: null,
  });
}

const points = (ruleId: string) => RISK_RUBRIC.find((r) => r.ruleId === ruleId)?.points;

describe("RISK_RUBRIC", () => {
  it("matches the spec point values exactly", () => {
    expect(Object.fromEntries(RISK_RUBRIC.map((r) => [r.ruleId, r.points]))).toEqual({
      minimum_revenue_penalty_trap: 35,
      unpaid_extra_chores_clause: 20,
      long_exclusivity_lockin: 15,
      high_penalty_exposure: 15,
      interest_above_bcb: 25,
      hidden_annual_or_admin_fee: 15,
      home_utility_stability: 25,
      illegal_double_rental_guarantee: 30,
      company_not_active: 30,
      company_younger_than_6_months: 15,
      low_complaint_resolution: 15,
    });
  });
});

describe("computeDeterministicRisk", () => {
  it("starts at zero with the low label", () => {
    const risk = riskFor([]);
    expect(risk).toEqual({ score: 0, level: "low", labelPtBr: RISK_LEVEL_LABELS.low, breakdown: [] });
  });

  it.each([
    ["minimum_revenue_penalty_trap", 35],
    ["unpaid_extra_chores_clause", 20],
    ["long_exclusivity_lockin", 15],
    ["hidden_annual_or_admin_fee", 15],
    ["illegal_double_rental_guarantee", 30],
  ] as const)("flag %s adds %i points", (flag, expected) => {
    const risk = riskFor([flag]);
    expect(risk.score).toBe(expected);
    expect(risk.breakdown).toHaveLength(1);
    expect(risk.breakdown[0].pointsAdded).toBe(expected);
  });

  it("counts flags found only on clauses", () => {
    const risk = computeDeterministicRisk({
      extracted: makeDoc({
        extractedClauses: [{ clauseLabel: "Cl. 1", originalQuote: "x", flagCode: "unpaid_extra_chores_clause" }],
      }),
      companyCheck: null,
      bcbBenchmark: BCB,
      consumerComplaints: null,
    });
    expect(risk.score).toBe(20);
  });

  it("scores utility threats once, whichever utility flags are present", () => {
    expect(riskFor(["utility_shutoff_warning"]).score).toBe(25);
    expect(riskFor(["power_diversion_accusation", "solar_grid_connection_dispute", "utility_shutoff_warning"]).score).toBe(25);
  });

  it("applies the 18-month duration threshold", () => {
    expect(riskFor([], { contractDurationMonths: 18 }).score).toBe(15);
    expect(riskFor([], { contractDurationMonths: 17 }).score).toBe(0);
    expect(riskFor(["long_exclusivity_lockin"], { contractDurationMonths: 24 }).score).toBe(15);
  });

  it("applies the R$ 5.000 penalty threshold", () => {
    expect(riskFor([], { penaltyAmountBrl: 5000 }).score).toBe(15);
    expect(riskFor([], { penaltyAmountBrl: 4999.99 }).score).toBe(0);
  });

  it("scores interest only when above the BCB benchmark", () => {
    expect(riskFor([], { monthlyInterestRatePct: 18.9 }).score).toBe(25);
    expect(riskFor([], { monthlyInterestRatePct: 14.5 }).score).toBe(0);
    expect(
      computeDeterministicRisk({
        extracted: makeDoc({ monthlyInterestRatePct: 18.9 }),
        companyCheck: null,
        bcbBenchmark: null,
        consumerComplaints: null,
      }).score,
    ).toBe(0);
  });

  it("mentions when the BCB benchmark is a cached reference", () => {
    const risk = computeDeterministicRisk({
      extracted: makeDoc({ monthlyInterestRatePct: 18.9 }),
      companyCheck: null,
      bcbBenchmark: BCB_FALLBACK,
      consumerComplaints: null,
    });
    expect(risk.breakdown[0].reasonPtBr).toContain("em cache");
  });

  it("ignores implausible OCR numbers", () => {
    expect(riskFor([], { monthlyInterestRatePct: 189 }).score).toBe(0);
    expect(riskFor([], { penaltyAmountBrl: Number.NaN }).score).toBe(0);
    expect(riskFor([], { penaltyAmountBrl: -20000 }).score).toBe(0);
    expect(riskFor([], { contractDurationMonths: 2400 }).score).toBe(0);
  });

  it("scores company status and age only for verified lookups", () => {
    const base = { extracted: makeDoc(), bcbBenchmark: BCB, consumerComplaints: null };
    expect(computeDeterministicRisk({ ...base, companyCheck: makeCompany({ situacaoCadastral: "BAIXADA" }) }).score).toBe(30);
    expect(computeDeterministicRisk({ ...base, companyCheck: makeCompany({ situacaoCadastral: "ativa" }) }).score).toBe(0);
    expect(computeDeterministicRisk({ ...base, companyCheck: makeCompany({ companyAgeMonths: 3 }) }).score).toBe(15);
    expect(computeDeterministicRisk({ ...base, companyCheck: makeCompany({ companyAgeMonths: 6 }) }).score).toBe(0);
    expect(
      computeDeterministicRisk({
        ...base,
        companyCheck: makeCompany({ situacaoCadastral: "INAPTA", dataSource: "cached_fallback" }),
      }).score,
    ).toBe(30);
    expect(
      computeDeterministicRisk({
        ...base,
        companyCheck: makeCompany({ situacaoCadastral: "NÃO CONSULTADA", companyAgeMonths: null, dataSource: "unavailable" }),
      }).score,
    ).toBe(0);
  });

  it("applies the 70% complaint resolution threshold", () => {
    const base = { extracted: makeDoc(), companyCheck: null, bcbBenchmark: BCB };
    expect(computeDeterministicRisk({ ...base, consumerComplaints: complaints(66.4) }).score).toBe(15);
    expect(computeDeterministicRisk({ ...base, consumerComplaints: complaints(70) }).score).toBe(0);
  });

  it("caps the score at 100 while keeping every factor visible", () => {
    const risk = computeDeterministicRisk({
      extracted: makeDoc({
        detectedFlags: [
          "minimum_revenue_penalty_trap",
          "unpaid_extra_chores_clause",
          "illegal_double_rental_guarantee",
          "utility_shutoff_warning",
        ],
        penaltyAmountBrl: 20000,
      }),
      companyCheck: makeCompany({ situacaoCadastral: "BAIXADA", companyAgeMonths: 2 }),
      bcbBenchmark: BCB,
      consumerComplaints: complaints(50),
    });
    expect(risk.score).toBe(100);
    expect(risk.level).toBe("high");
    expect(risk.breakdown.reduce((sum, b) => sum + b.pointsAdded, 0)).toBeGreaterThan(100);
  });

  it("maps score ranges to the spec labels", () => {
    expect([0, 34, 35, 64, 65, 100].map(scoreToLevel)).toEqual(["low", "low", "moderate", "moderate", "high", "high"]);
    expect(RISK_LEVEL_LABELS).toEqual({
      low: "Atenção baixa — Leia com calma antes de decidir",
      moderate: "Atenção moderada — Alguns pontos valem revisão",
      high: "Atenção alta — Vale revisar com um profissional antes de assinar",
    });
  });

  it("every breakdown item uses its rubric label and points", () => {
    const risk = riskFor(["minimum_revenue_penalty_trap", "hidden_annual_or_admin_fee"], { annualFeeBrl: 358.8 });
    for (const item of risk.breakdown) {
      const rule = RISK_RUBRIC.find((r) => r.ruleId === item.ruleId);
      expect(rule).toBeDefined();
      expect(item.labelPtBr).toBe(rule?.labelPtBr);
      expect(item.pointsAdded).toBe(points(item.ruleId));
      expect(item.reasonPtBr.length).toBeGreaterThan(10);
    }
  });
});

describe("computeFinancialImpact", () => {
  it("computes compound annual rate, 6-month debt and BCB difference", () => {
    const math = computeFinancialImpact(makeDoc({ docType: "credit_card_or_loan", monthlyInterestRatePct: 18.9 }), BCB);
    expect(math.annualEffectiveRatePct).toBe(698.3);
    expect(math.sixMonthDebtOn500Brl).toBe(1412.74);
    expect(math.vsBcbDifferencePctPoints).toBe(4.4);
    expect(math.plainMathHighlights.join(" ")).toContain("R$ 1.412,74");
    expect(math.plainMathHighlights.some((h) => h.includes("não podem passar do valor original"))).toBe(true);
  });

  it("matches the spec formulas", () => {
    const r = 0.1;
    const math = computeFinancialImpact(makeDoc({ monthlyInterestRatePct: 10 }), null);
    expect(math.annualEffectiveRatePct).toBe(Math.round((Math.pow(1 + r, 12) - 1) * 1000) / 10);
    expect(math.sixMonthDebtOn500Brl).toBe(Math.round(500 * Math.pow(1 + r, 6) * 100) / 100);
    expect(math.vsBcbDifferencePctPoints).toBeUndefined();
  });

  it("reports rates below the benchmark honestly", () => {
    const math = computeFinancialImpact(makeDoc({ monthlyInterestRatePct: 9.5 }), BCB);
    expect(math.vsBcbDifferencePctPoints).toBe(-5);
    expect(math.plainMathHighlights.join(" ")).toContain("abaixo da média");
  });

  it("computes penalty exposure and monthly break-even", () => {
    const math = computeFinancialImpact(makeDoc({ penaltyAmountBrl: 20000, contractDurationMonths: 24 }), BCB);
    expect(math.worstCasePenaltyBrl).toBe(20000);
    expect(math.monthlyBreakEvenTargetBrl).toBe(833.33);
    expect(math.plainMathHighlights.join(" ")).toContain("R$ 833,33");
  });

  it("skips break-even without a duration", () => {
    const math = computeFinancialImpact(makeDoc({ penaltyAmountBrl: 20000, contractDurationMonths: 0 }), BCB);
    expect(math.monthlyBreakEvenTargetBrl).toBeUndefined();
  });

  it("warns instead of computing with an implausible rate", () => {
    const math = computeFinancialImpact(makeDoc({ monthlyInterestRatePct: 189 }), BCB);
    expect(math.annualEffectiveRatePct).toBeUndefined();
    expect(math.plainMathHighlights[0]).toContain("fora do normal");
  });

  it("returns an empty highlight list when there are no numbers", () => {
    expect(computeFinancialImpact(makeDoc(), BCB)).toEqual({ plainMathHighlights: [] });
  });

  it("formats Brazilian currency with a regular space", () => {
    expect(formatBrl(20000)).toBe("R$ 20.000,00");
  });
});
