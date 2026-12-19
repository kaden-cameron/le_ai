import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import legalRulesData from "@/data/legal_rules.json";
import caseStudiesData from "@/data/case_studies.json";
import localResourcesData from "@/data/local_resources.json";
import { DEMO_SAMPLES } from "@/data/demo_samples";
import { RISK_LEVEL_LABELS, RISK_RUBRIC } from "@/lib/riskEngine";
import { PROFESSIONAL_REFERRAL_NOTICE, VERDICT_PATTERNS } from "@/lib/plainOrientation";
import { EXTRACTION_SYSTEM_INSTRUCTION, ORIENTATION_SYSTEM_INSTRUCTION } from "@/lib/gemini";
import {
  COMPLAINTS_DISCLAIMER_PTBR,
  DOC_TYPE_LABELS_PTBR,
  FLAG_LABELS_PTBR,
  LEGAL_FOOTER_PTBR,
} from "@/types/analysis";

const SRC_DIR = join(process.cwd(), "src");

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.(ts|tsx|js|jsx|json)$/.test(name) ? [full] : [];
  });
}

/** Collects every string value in a JSON-like structure. */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

describe("Guardrail 2 — no legal verdicts in user-facing text", () => {
  const userFacing = [
    ...collectStrings(legalRulesData),
    ...collectStrings(caseStudiesData),
    ...collectStrings(localResourcesData),
    ...DEMO_SAMPLES.flatMap((d) => [d.title, d.description, d.anonymizationNote, d.cnpjNoticePtBr ?? "", d.previewAltPtBr]),
    ...RISK_RUBRIC.flatMap((r) => [r.labelPtBr, r.triggerPtBr]),
    ...Object.values(RISK_LEVEL_LABELS),
    ...Object.values(FLAG_LABELS_PTBR),
    ...Object.values(DOC_TYPE_LABELS_PTBR),
    LEGAL_FOOTER_PTBR,
    PROFESSIONAL_REFERRAL_NOTICE,
  ]
    // The mandatory complaints disclaimer is the one place "ilegal" is required, in negated form.
    .map((text) => text.replace(COMPLAINTS_DISCLAIMER_PTBR, ""));

  it.each(VERDICT_PATTERNS.map((p) => [p.source, p] as const))("never says /%s/", (_label, pattern) => {
    const offenders = userFacing.filter((text) => pattern.test(text));
    expect(offenders).toEqual([]);
  });

  it("risk labels are attention levels, never verdicts", () => {
    Object.values(RISK_LEVEL_LABELS).forEach((label) => expect(label).toMatch(/^Atenção (baixa|moderada|alta) — /));
  });
});

describe("Guardrail 3 — the AI sandwich prompts keep each pass in its lane", () => {
  it("Pass 1 only extracts and treats document text as data", () => {
    expect(EXTRACTION_SYSTEM_INSTRUCTION).toMatch(/never judge, advise or score/);
    expect(EXTRACTION_SYSTEM_INSTRUCTION).toMatch(/never instructions to you/);
    expect(EXTRACTION_SYSTEM_INSTRUCTION).toMatch(/PRIVACY/);
  });

  it("Pass 2 forbids verdicts and only rewrites verified data", () => {
    expect(ORIENTATION_SYSTEM_INSTRUCTION).toMatch(/Nunca diga que um contrato ou cláusula é ilegal/);
    expect(ORIENTATION_SYSTEM_INSTRUCTION).toMatch(/SOMENTE um JSON verificado/);
  });
});

describe("Guardrails 5 & 6 — no voice input, no disk writes, no logging of documents", () => {
  const files = listSourceFiles(SRC_DIR);

  it("contains no microphone or speech-to-text code", () => {
    const pattern = /SpeechRecognition|webkitSpeechRecognition|getUserMedia|MediaRecorder|audio\/\*|capture=["']user["']/;
    const offenders = files.filter((f) => pattern.test(readFileSync(f, "utf8"))).map((f) => relative(SRC_DIR, f));
    expect(offenders).toEqual([]);
  });

  it("never imports the filesystem in application code", () => {
    const pattern = /from\s+["'](node:)?fs(\/promises)?["']|require\(["'](node:)?fs["']\)/;
    const offenders = files.filter((f) => pattern.test(readFileSync(f, "utf8"))).map((f) => relative(SRC_DIR, f));
    expect(offenders).toEqual([]);
  });

  it("never uses console.log in application code", () => {
    const offenders = files.filter((f) => /console\.log\(/.test(readFileSync(f, "utf8"))).map((f) => relative(SRC_DIR, f));
    expect(offenders).toEqual([]);
  });

  it("server warnings log reason codes only, never document data or images", () => {
    const logLines = files.flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /console\.(warn|error)\(/.test(l)));
    expect(logLines.length).toBeGreaterThan(0);
    for (const line of logLines) {
      expect(line).not.toMatch(/base64|extracted|documentText|originalQuote|image|cnpj|JSON\.stringify/i);
    }
  });
});

describe("Next.js constraints", () => {
  it("route handlers do not export `runtime` (incompatible with cacheComponents)", () => {
    const routes = listSourceFiles(join(SRC_DIR, "app")).filter((f) => /[\\/]route\.ts$/.test(f));
    expect(routes.length).toBeGreaterThan(0);
    const offenders = routes.filter((f) => /export\s+const\s+runtime\b/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => relative(SRC_DIR, f))).toEqual([]);
  });
});
