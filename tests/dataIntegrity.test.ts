import { describe, expect, it } from "vitest";
import legalRulesData from "@/data/legal_rules.json";
import complaintsData from "@/data/complaints.json";
import caseStudiesData from "@/data/case_studies.json";
import localResourcesData from "@/data/local_resources.json";
import { DEMO_SAMPLES } from "@/data/demo_samples";
import { isValidCnpj } from "@/lib/externalApis";
import { normalizeText, matchSourcesAndComplaints } from "@/lib/sourceMatcher";
import { computeDeterministicRisk, computeFinancialImpact } from "@/lib/riskEngine";
import { BCB_FALLBACK } from "@/lib/externalApis";
import type {
  CaseStudiesFile,
  ComplaintsSnapshotFile,
  LegalRulesFile,
  LocalResourcesFile,
} from "@/types/analysis";
import {
  COMPLAINTS_DISCLAIMER_PTBR,
  FLAG_CODES,
  isDocumentType,
  isFlagCode,
} from "@/types/analysis";
import { makeCompany } from "./helpers";

const legal = legalRulesData as LegalRulesFile;
const complaints = complaintsData as ComplaintsSnapshotFile;
const cases = caseStudiesData as CaseStudiesFile;
const resources = localResourcesData as LocalResourcesFile;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ruleById = new Map(legal.rules.map((r) => [r.id, r]));

describe("legal_rules.json", () => {
  it("has unique, ASCII snake_case ids", () => {
    const ids = legal.rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[a-z0-9_]+$/));
  });

  it("only uses the two legal buckets and valid enums", () => {
    for (const rule of legal.rules) {
      expect(["legislation", "official_guidance"]).toContain(rule.category);
      expect(rule.appliesToFlags.length).toBeGreaterThan(0);
      rule.appliesToFlags.forEach((f) => expect(isFlagCode(f), `${rule.id}: ${f}`).toBe(true));
      rule.appliesToDocTypes.forEach((d) => expect(isDocumentType(d), `${rule.id}: ${d}`).toBe(true));
    }
  });

  it("links legislation to official government texts", () => {
    for (const rule of legal.rules) {
      expect(rule.officialUrl).toMatch(/^https:\/\//);
      expect(rule.lastVerified).toMatch(ISO_DATE);
      expect(rule.summaryPtBr.length).toBeGreaterThan(40);
      if (rule.category === "legislation") {
        expect(rule.officialUrl, rule.id).toMatch(/^https:\/\/www\.planalto\.gov\.br\//);
      }
    }
  });

  it("includes every rule required by the spec", () => {
    for (const id of [
      "cdc_art_51",
      "cdc_art_46_47",
      "cdc_art_49",
      "cdc_art_52",
      "cc_art_423",
      "lei_inquilinato_art_37",
      "aneel_ren_1000_corte",
      "aneel_ren_1000_solar",
      "aneel_ren_1000_toi",
      "defensoria_sp_guide",
      "procon_sp_guide",
    ]) {
      expect(ruleById.has(id), id).toBe(true);
    }
  });

  it("covers every flag with at least one source", () => {
    for (const flag of FLAG_CODES) {
      expect(legal.rules.some((r) => r.appliesToFlags.includes(flag)), flag).toBe(true);
    }
  });
});

describe("complaints.json", () => {
  it("carries the exact mandatory disclaimer and dated snapshot metadata", () => {
    expect(complaints.legalDisclaimer).toBe(COMPLAINTS_DISCLAIMER_PTBR);
    expect(complaints.snapshotPeriod).toBe("Dados Abertos Consumidor.gov.br (2024)");
    expect(complaints.snapshotDate).toMatch(ISO_DATE);
    expect(complaints.sourceUrl).toMatch(/^https:\/\/www\.consumidor\.gov\.br\//);
    expect(["approximate", "official_extract"]).toContain(complaints.dataQuality);
  });

  it("has sane statistics", () => {
    for (const entry of complaints.entries) {
      expect(entry.resolutionRatePct).toBeGreaterThanOrEqual(0);
      expect(entry.resolutionRatePct).toBeLessThanOrEqual(100);
      expect(entry.satisfactionScoreOutOf5).toBeGreaterThanOrEqual(0);
      expect(entry.satisfactionScoreOutOf5).toBeLessThanOrEqual(5);
      expect(entry.avgResponseDays).toBeGreaterThan(0);
      expect(Number.isInteger(entry.totalComplaints)).toBe(true);
      if (entry.cnpjRoot) expect(entry.cnpjRoot).toMatch(/^\d{8}$/);
    }
  });

  it("uses normalized, unambiguous match tokens", () => {
    const owner = new Map<string, string>();
    for (const entry of complaints.entries) {
      expect(entry.matchTokens.length).toBeGreaterThan(0);
      for (const token of entry.matchTokens) {
        expect(token, `${entry.companyName}: "${token}" must be pre-normalized`).toBe(normalizeText(token));
        expect(owner.get(token), `token "${token}" used twice`).toBeUndefined();
        owner.set(token, entry.companyName);
      }
    }
  });

  it("includes the São Paulo essential-service providers", () => {
    const names = complaints.entries.map((e) => e.companyName).join(" | ");
    expect(names).toContain("Enel");
    expect(names).toContain("Sabesp");
  });
});

describe("case_studies.json", () => {
  it("has 5 anonymized case studies covering every category", () => {
    expect(cases.caseStudies).toHaveLength(5);
    expect(new Set(cases.caseStudies.map((c) => c.id)).size).toBe(5);
    expect(new Set(cases.caseStudies.map((c) => c.category))).toEqual(
      new Set(["moradia_energia", "contratos", "cartoes_credito"]),
    );
    cases.caseStudies.forEach((c) => expect(c.anonymizedPersona).toMatch(/caso ilustrativo/));
  });

  it("references existing sources in the right bucket", () => {
    for (const c of cases.caseStudies) {
      expect(isDocumentType(c.docType)).toBe(true);
      c.flags.forEach((f) => expect(isFlagCode(f)).toBe(true));
      c.legislationIds.forEach((id) => expect(ruleById.get(id)?.category, `${c.id} → ${id}`).toBe("legislation"));
      c.officialGuidanceIds.forEach((id) =>
        expect(ruleById.get(id)?.category, `${c.id} → ${id}`).toBe("official_guidance"),
      );
      expect(c.legislationIds.length + c.officialGuidanceIds.length).toBeGreaterThan(0);
      expect(c.nextSteps.length).toBeGreaterThan(0);
      expect(c.tags.length).toBeGreaterThan(0);
    }
  });

  it("seeds 4 community discussions with anonymous authors", () => {
    expect(cases.communityIssues).toHaveLength(4);
    for (const issue of cases.communityIssues) {
      expect(issue.comments.length).toBeGreaterThan(0);
      for (const comment of issue.comments) {
        expect(comment.isSeed).toBe(true);
        expect(Number.isNaN(Date.parse(comment.createdAt))).toBe(false);
        // Neighbourhood labels only — never a personal name.
        expect(comment.authorLabel).toMatch(/^(Vizinh|Morador|Inquilin|Músico)/);
      }
    }
  });
});

describe("local_resources.json", () => {
  const official = resources.officialChannels.items;
  const community = resources.communityChannels.items;

  it("lists the official free channels with correct phone numbers", () => {
    const byId = new Map(official.map((r) => [r.id, r]));
    expect(byId.get("defensoria_sp")?.phone).toBe("0800 773 4340");
    expect(byId.get("defensoria_sp")?.url).toBe("https://www.defensoria.sp.def.br");
    expect(byId.get("procon_sp")?.phone).toBe("151");
    expect(byId.get("procon_sp")?.url).toBe("https://www.procon.sp.gov.br");
    expect(byId.get("ouvidoria_aneel")?.phone).toBe("167");
    expect(byId.has("consumidor_gov")).toBe(true);
    expect(byId.has("cras_perus")).toBe(true);
  });

  it("keeps Amigos de Perus in the separate, clearly non-official group", () => {
    expect(official.some((r) => r.name.includes("Amigos de Perus"))).toBe(false);
    expect(community.map((r) => r.id)).toEqual(["amigos_de_perus_facebook", "amigos_de_perus_instagram"]);
    expect(resources.communityChannels.groupNote).toMatch(/não são órgãos jurídicos/);
    community.forEach((r) => expect(r.descriptionPtBr).toMatch(/não órgão jurídico/));
    expect(community[0].url).toBe("https://www.facebook.com/groups/1792295931431997");
  });

  it("uses https links everywhere", () => {
    [...official, ...community].forEach((r) => {
      if (r.url) expect(r.url).toMatch(/^https:\/\//);
    });
  });
});

describe("demo_samples.ts", () => {
  it("ships the 3 required demos", () => {
    expect(DEMO_SAMPLES.map((d) => d.chipLabel)).toEqual(["Contrato Musical", "Cartão de Loja", "Aviso de Energia/Solar"]);
  });

  it.each(DEMO_SAMPLES.map((d) => [d.id, d] as const))("%s is internally consistent", (_id, demo) => {
    const { extracted } = demo;
    for (const clause of extracted.extractedClauses) {
      expect(demo.documentText, `${clause.clauseLabel} must be verbatim`).toContain(clause.originalQuote);
    }
    expect(new Set(extracted.detectedFlags)).toEqual(new Set(extracted.extractedClauses.map((c) => c.flagCode)));
    if (extracted.cnpj) {
      expect(extracted.cnpj).toMatch(/^\d{14}$/);
      expect(isValidCnpj(extracted.cnpj)).toBe(true);
      expect(demo.cnpjNoticePtBr).toBeTruthy();
    }
    expect(demo.previewImageDataUri.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    const svg = decodeURIComponent(demo.previewImageDataUri.split(",")[1]);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("EXEMPLO ANÔNIMO");
    expect(demo.previewAltPtBr.length).toBeGreaterThan(20);
  });

  it("contains no personal data patterns (CPF, RG, phone, e-mail)", () => {
    for (const demo of DEMO_SAMPLES) {
      expect(demo.documentText).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
      expect(demo.documentText).not.toMatch(/\b\d{2}\.\d{3}\.\d{3}-[\dxX]\b/);
      expect(demo.documentText).not.toMatch(/\(?\d{2}\)?\s?9\d{4}-?\d{4}/);
      expect(demo.documentText).not.toMatch(/[\w.]+@[\w.]+/);
    }
  });

  it("produce the expected deterministic scores offline", () => {
    const expected = { demo_music_contract: [85, "high"], demo_store_card: [40, "moderate"], demo_energy_solar: [55, "moderate"] };
    for (const demo of DEMO_SAMPLES) {
      const companyCheck = demo.extracted.cnpj ? makeCompany({ cnpj: demo.extracted.cnpj }) : null;
      const sources = matchSourcesAndComplaints(demo.extracted, companyCheck);
      const risk = computeDeterministicRisk({
        extracted: demo.extracted,
        companyCheck,
        bcbBenchmark: BCB_FALLBACK,
        consumerComplaints: sources.consumerComplaints,
      });
      expect([risk.score, risk.level], demo.id).toEqual(expected[demo.id]);
      expect(computeFinancialImpact(demo.extracted, BCB_FALLBACK).plainMathHighlights.length).toBeGreaterThan(0);
    }
  });
});
