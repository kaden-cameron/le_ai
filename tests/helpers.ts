import type { BrasilApiCompany, ExtractedDocument } from "@/types/analysis";

export function makeDoc(overrides: Partial<ExtractedDocument> = {}): ExtractedDocument {
  return {
    docType: "other",
    documentTitle: "Documento de teste",
    cnpj: null,
    companyName: null,
    monthlyInterestRatePct: null,
    annualFeeBrl: null,
    penaltyAmountBrl: null,
    contractDurationMonths: null,
    detectedFlags: [],
    extractedClauses: [],
    ...overrides,
  };
}

export function makeCompany(overrides: Partial<BrasilApiCompany> = {}): BrasilApiCompany {
  return {
    cnpj: "19131243000197",
    razaoSocial: "EMPRESA TESTE LTDA",
    nomeFantasia: null,
    situacaoCadastral: "ATIVA",
    dataInicioAtividade: "2015-01-01",
    companyAgeMonths: 120,
    cnaePrincipal: "0000-0/00 — Teste",
    capitalSocialBrl: 1000,
    uf: "SP",
    municipio: "SAO PAULO",
    dataSource: "live_brasilapi",
    fetchedAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}
