"use client";

import { useState } from "react";
import { Calculator, HelpCircle, Info, Trash2 } from "lucide-react";
import { AttentionGauge } from "@/components/AttentionGauge";
import { AudioSummaryPlayer } from "@/components/AudioSummaryPlayer";
import { ClauseReviewCard } from "@/components/ClauseReviewCard";
import { NextStepsCard } from "@/components/NextStepsCard";
import { RiskBreakdownModal } from "@/components/RiskBreakdownModal";
import { SourcesSection } from "@/components/SourcesSection";
import { LegalFooter, ScreenHeader, SectionTitle, StatusChip } from "@/components/ui";
import { formatBrl, formatPct } from "@/lib/riskEngine";
import type { AnalyzeDocumentResponse } from "@/types/analysis";
import { DOC_TYPE_LABELS_PTBR, LEGAL_FOOTER_PTBR } from "@/types/analysis";

interface ResultViewProps {
  result: AnalyzeDocumentResponse;
  onBack: () => void;
  onEraseNow: () => void;
}

export function ResultView({ result, onBack, onEraseNow }: ResultViewProps) {
  const [rubricOpen, setRubricOpen] = useState(false);

  const { extracted, risk, financialMath, bcbBenchmark, plainSummary, sources, companyCheck, meta } = result;
  const hasRateComparison =
    extracted.monthlyInterestRatePct !== null && bcbBenchmark !== null && extracted.monthlyInterestRatePct > 0;
  const maxRate = hasRateComparison
    ? Math.max(extracted.monthlyInterestRatePct!, bcbBenchmark!.monthlyAvgRatePct, 1) * 1.15
    : 1;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-nav animate-fade-in">
      <ScreenHeader
        title="Resultado"
        subtitle={DOC_TYPE_LABELS_PTBR[extracted.docType]}
        onBack={onBack}
        backLabel="Voltar para analisar outro documento"
        actions={
          <button
            type="button"
            onClick={onEraseNow}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-danger-on-dark bg-panel px-3.5 py-2 text-small font-semibold text-danger-on-dark transition-colors hover:bg-panel-raised tap-target"
          >
            <Trash2 aria-hidden className="size-4" />
            Apagar agora
          </button>
        }
      />

      <div className="space-y-5 px-5">
        {/* Honest pipeline notices (demo mode, cached BCB, etc.) */}
        {meta.noticesPtBr.length > 0 ? (
          <div className="panel space-y-1.5 p-4 text-small text-fog">
            {meta.noticesPtBr.map((notice) => (
              <p key={notice} className="flex items-start gap-2">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-lime" />
                <span>{notice}</span>
              </p>
            ))}
          </div>
        ) : null}

        {/* Attention Score Card (reference "Security status" semicircle gauge card) */}
        <section aria-label="Pontuação de atenção" className="card-paper space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-ink">Nível de atenção</h2>
            <StatusChip tone={risk.level === "high" ? "coral" : risk.level === "moderate" ? "amber" : "green"}>
              {risk.level === "high" ? "Atenção alta" : risk.level === "moderate" ? "Atenção moderada" : "Atenção baixa"}
            </StatusChip>
          </div>

          <AttentionGauge score={risk.score} level={risk.level} />

          <div className="space-y-2 border-t border-line-dark pt-4">
            <p className="text-lg font-semibold text-ink">{plainSummary.headline}</p>
            <p className="text-body text-ink-muted">{plainSummary.overviewPtBr}</p>
          </div>

          <button
            type="button"
            onClick={() => setRubricOpen(true)}
            className="btn-secondary w-full"
          >
            <HelpCircle aria-hidden className="size-5" />
            Como calculamos isso?
          </button>
        </section>

        {/* Browser pt-BR TTS Player */}
        <AudioSummaryPlayer scriptPtBr={plainSummary.spokenScriptPtBr} />

        {/* Financial Math Card (when numbers exist) */}
        {financialMath.plainMathHighlights.length > 0 ? (
          <section aria-labelledby="math-heading" className="space-y-3">
            <SectionTitle id="math-heading">Na ponta do lápis</SectionTitle>
            <div className="card space-y-4 p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-panel text-lime">
                  <Calculator aria-hidden className="size-4" />
                </span>
                <p className="font-semibold text-ink">Contas feitas pelo código (sem IA)</p>
              </div>

              {hasRateComparison ? (
                <div className="space-y-3 rounded-2xl bg-paper p-4">
                  <p className="text-small font-semibold text-ink">Juros mensais vs. média do Banco Central</p>
                  <div className="space-y-2.5 text-small">
                    <div>
                      <div className="flex justify-between font-medium text-ink">
                        <span>Este documento</span>
                        <span>{formatPct(extracted.monthlyInterestRatePct!)} a.m.</span>
                      </div>
                      <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-card">
                        <div
                          className="h-full rounded-full bg-panel"
                          style={{ width: `${Math.min(100, (extracted.monthlyInterestRatePct! / maxRate) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-ink-muted">
                        <span>Média Banco Central ({bcbBenchmark!.referenceDate})</span>
                        <span>{formatPct(bcbBenchmark!.monthlyAvgRatePct)} a.m.</span>
                      </div>
                      <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-card">
                        <div
                          className="h-full rounded-full bg-lime"
                          style={{ width: `${Math.min(100, (bcbBenchmark!.monthlyAvgRatePct / maxRate) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {financialMath.sixMonthDebtOn500Brl || financialMath.worstCasePenaltyBrl ? (
                <dl className="grid grid-cols-2 gap-3 text-small">
                  {financialMath.sixMonthDebtOn500Brl ? (
                    <div className="rounded-2xl bg-paper p-3.5">
                      <dt className="text-ink-muted">R$ 500 por 6 meses</dt>
                      <dd className="mt-0.5 text-lg font-semibold text-ink">
                        {formatBrl(financialMath.sixMonthDebtOn500Brl)}
                      </dd>
                    </div>
                  ) : null}
                  {financialMath.annualEffectiveRatePct ? (
                    <div className="rounded-2xl bg-paper p-3.5">
                      <dt className="text-ink-muted">Juros ao ano (composto)</dt>
                      <dd className="mt-0.5 text-lg font-semibold text-ink">
                        {formatPct(financialMath.annualEffectiveRatePct)}
                      </dd>
                    </div>
                  ) : null}
                  {financialMath.worstCasePenaltyBrl ? (
                    <div className="rounded-2xl bg-paper p-3.5">
                      <dt className="text-ink-muted">Multa / cobrança citada</dt>
                      <dd className="mt-0.5 text-lg font-semibold text-ink">
                        {formatBrl(financialMath.worstCasePenaltyBrl)}
                      </dd>
                    </div>
                  ) : null}
                  {financialMath.monthlyBreakEvenTargetBrl ? (
                    <div className="rounded-2xl bg-paper p-3.5">
                      <dt className="text-ink-muted">Média por mês</dt>
                      <dd className="mt-0.5 text-lg font-semibold text-ink">
                        {formatBrl(financialMath.monthlyBreakEvenTargetBrl)}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}

              <ul className="space-y-2 text-small text-ink">
                {financialMath.plainMathHighlights.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-panel" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {/* Flagged clauses */}
        <section aria-labelledby="clauses-heading" className="space-y-3">
          <SectionTitle
            id="clauses-heading"
            aside={<span className="text-small text-fog">{plainSummary.clauses.length} ponto(s)</span>}
          >
            Cláusulas para revisar
          </SectionTitle>

          {plainSummary.clauses.length === 0 ? (
            <div className="card p-5 text-small text-ink">
              Não encontramos cláusulas de atenção específicas neste documento. Mesmo assim, leia tudo com calma antes de
              assinar.
            </div>
          ) : (
            <div className="space-y-3">
              {plainSummary.clauses.map((clause, index) => (
                <ClauseReviewCard key={`${clause.clauseLabel}-${index}`} clause={clause} highlighted={index === 0} />
              ))}
            </div>
          )}
        </section>

        {/* Separated Sources (Legislação | Orientação Oficial | Empresa & Reclamações) */}
        <SourcesSection sources={sources} companyCheck={companyCheck} />

        {/* Next Steps + Copyable Summary */}
        <NextStepsCard
          steps={plainSummary.nextSteps}
          copyableSummary={plainSummary.copyableCaseSummaryPtBr}
          referralNotice={plainSummary.professionalReferralNotice}
        />

        {/* Ephemeral notice */}
        <p className="rounded-2xl bg-panel px-4 py-3.5 text-small text-fog">{result.ephemeralNotice}</p>
      </div>

      <LegalFooter>{LEGAL_FOOTER_PTBR}</LegalFooter>

      <RiskBreakdownModal open={rubricOpen} onClose={() => setRubricOpen(false)} risk={risk} />
    </div>
  );
}
