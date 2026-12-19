import { AlertTriangle, Building2, Landmark, MessageSquareWarning, Scale } from "lucide-react";
import { ExternalLink, SectionTitle, StatusChip } from "@/components/ui";
import { formatCnpj } from "@/lib/externalApis";
import { formatBrl, formatPct } from "@/lib/riskEngine";
import type { AnalysisResponse } from "@/types/analysis";
import { COMPLAINTS_DISCLAIMER_PTBR } from "@/types/analysis";

interface SourcesSectionProps {
  sources: AnalysisResponse["sources"];
  companyCheck: AnalysisResponse["companyCheck"];
}

function formatAge(months: number | null): string {
  if (months === null) return "Não informada";
  if (months < 12) return `${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "ano" : "anos"}`;
}

/**
 * Strictly separated into 3 distinct visual buckets (SPEC guardrail 3):
 *   1. Legislação (legislation)
 *   2. Orientação Oficial (official_guidance)
 *   3. Empresa & Reclamações de Consumidores (BrasilAPI + consumer_complaints)
 */
export function SourcesSection({ sources, companyCheck }: SourcesSectionProps) {
  return (
    <section aria-labelledby="sources-heading" className="space-y-4">
      <SectionTitle id="sources-heading">Fontes verificadas</SectionTitle>

      {/* Bucket 1: Legislação */}
      <div className="panel space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-src-legislation text-ink">
              <Scale aria-hidden className="size-4" />
            </span>
            <div>
              <h3 className="font-semibold text-snow">1. Legislação</h3>
              <p className="text-small text-fog-dark">Leis federais oficiais (Planalto)</p>
            </div>
          </div>
          <span className="rounded-full bg-panel-raised px-2.5 py-1 text-small text-fog">
            {sources.legislation.length}
          </span>
        </div>

        {sources.legislation.length === 0 ? (
          <p className="text-small text-fog-dark">Nenhuma lei específica listada para este documento.</p>
        ) : (
          <ul className="space-y-2.5">
            {sources.legislation.map((item) => (
              <li key={item.id} className="rounded-2xl bg-panel-raised p-4 space-y-1.5">
                <p className="text-small font-semibold text-src-legislation">{item.citation}</p>
                <p className="font-medium text-snow">{item.title}</p>
                <p className="text-small text-fog">{item.summaryPtBr}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-small text-fog-dark">
                  <ExternalLink href={item.officialUrl} className="font-medium text-lime">
                    Ler texto oficial
                  </ExternalLink>
                  <span>Verificado em {item.lastVerified}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Bucket 2: Orientação Oficial */}
      <div className="panel space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-src-guidance text-ink">
              <Landmark aria-hidden className="size-4" />
            </span>
            <div>
              <h3 className="font-semibold text-snow">2. Orientação Oficial</h3>
              <p className="text-small text-fog-dark">ANEEL, Procon-SP, Banco Central e Defensoria</p>
            </div>
          </div>
          <span className="rounded-full bg-panel-raised px-2.5 py-1 text-small text-fog">
            {sources.officialGuidance.length}
          </span>
        </div>

        {sources.officialGuidance.length === 0 ? (
          <p className="text-small text-fog-dark">Nenhuma orientação oficial específica listada.</p>
        ) : (
          <ul className="space-y-2.5">
            {sources.officialGuidance.map((item) => (
              <li key={item.id} className="rounded-2xl bg-panel-raised p-4 space-y-1.5">
                <p className="text-small font-semibold text-lime">{item.citation}</p>
                <p className="font-medium text-snow">{item.title}</p>
                <p className="text-small text-fog">{item.summaryPtBr}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-small text-fog-dark">
                  <ExternalLink href={item.officialUrl} className="font-medium text-lime">
                    Abrir guia oficial
                  </ExternalLink>
                  <span>Verificado em {item.lastVerified}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Bucket 3: Empresa & Reclamações de Consumidores */}
      <div className="panel space-y-4 p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-src-complaints text-ink">
            <MessageSquareWarning aria-hidden className="size-4" />
          </span>
          <div>
            <h3 className="font-semibold text-snow">3. Empresa &amp; Reclamações</h3>
            <p className="text-small text-fog-dark">Receita Federal (BrasilAPI) e Consumidor.gov.br</p>
          </div>
        </div>

        {/* BrasilAPI company card */}
        {companyCheck ? (
          <div className="card space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <Building2 aria-hidden className="mt-0.5 size-5 shrink-0 text-ink" />
                <div>
                  <p className="font-semibold text-ink">{companyCheck.razaoSocial}</p>
                  <p className="text-small text-ink-muted">CNPJ {formatCnpj(companyCheck.cnpj)}</p>
                </div>
              </div>
              <StatusChip
                tone={
                  companyCheck.situacaoCadastral === "ATIVA"
                    ? "green"
                    : companyCheck.dataSource === "unavailable"
                      ? "neutral"
                      : "coral"
                }
              >
                {companyCheck.situacaoCadastral}
              </StatusChip>
            </div>

            {companyCheck.dataSource !== "unavailable" ? (
              <dl className="grid grid-cols-2 gap-3 border-t border-line-dark pt-3 text-small">
                <div>
                  <dt className="text-ink-muted">Tempo de abertura</dt>
                  <dd className="font-medium text-ink">{formatAge(companyCheck.companyAgeMonths)}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Cidade / UF</dt>
                  <dd className="font-medium text-ink">
                    {[companyCheck.municipio, companyCheck.uf].filter(Boolean).join(" / ") || "Não informado"}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-ink-muted">Atividade principal (CNAE)</dt>
                  <dd className="font-medium text-ink">{companyCheck.cnaePrincipal || "Não informada"}</dd>
                </div>
                {companyCheck.capitalSocialBrl > 0 ? (
                  <div className="col-span-2">
                    <dt className="text-ink-muted">Capital social</dt>
                    <dd className="font-medium text-ink">{formatBrl(companyCheck.capitalSocialBrl)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}

            <p className="text-small text-ink-muted">
              Fonte:{" "}
              {companyCheck.dataSource === "live_brasilapi"
                ? "Consulta ao vivo na Receita Federal (BrasilAPI)"
                : companyCheck.dataSource === "cached_fallback"
                  ? "Referência em cache (consulta ao vivo indisponível)"
                  : "Consulta à Receita Federal indisponível agora"}
            </p>
          </div>
        ) : (
          <p className="rounded-2xl bg-panel-raised p-3.5 text-small text-fog-dark">
            Nenhum CNPJ válido apareceu neste documento para consulta na Receita Federal.
          </p>
        )}

        {/* Consumer complaints */}
        {sources.consumerComplaints ? (
          <div className="space-y-3 rounded-2xl bg-panel-raised p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-snow">{sources.consumerComplaints.companyMatched}</p>
              <span className="text-small text-fog-dark">{sources.consumerComplaints.snapshotPeriod}</span>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-small">
              <div className="rounded-xl bg-panel p-3">
                <dt className="text-fog-dark">Índice de solução</dt>
                <dd className="mt-0.5 text-xl font-semibold text-lime">
                  {formatPct(sources.consumerComplaints.resolutionRatePct)}
                </dd>
              </div>
              <div className="rounded-xl bg-panel p-3">
                <dt className="text-fog-dark">Tempo médio de resposta</dt>
                <dd className="mt-0.5 text-xl font-semibold text-snow">
                  {sources.consumerComplaints.avgResponseDays.toFixed(1).replace(".", ",")} dias
                </dd>
              </div>
              <div className="rounded-xl bg-panel p-3">
                <dt className="text-fog-dark">Reclamações no recorte</dt>
                <dd className="mt-0.5 font-medium text-snow">
                  {sources.consumerComplaints.totalComplaints.toLocaleString("pt-BR")}
                </dd>
              </div>
              <div className="rounded-xl bg-panel p-3">
                <dt className="text-fog-dark">Satisfação</dt>
                <dd className="mt-0.5 font-medium text-snow">
                  {sources.consumerComplaints.satisfactionScoreOutOf5.toFixed(1).replace(".", ",")} / 5
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="rounded-2xl bg-panel-raised p-3.5 text-small text-fog-dark">
            Não encontramos histórico desta empresa no recorte local do Consumidor.gov.br.
          </p>
        )}

        {/* Mandatory inline complaints disclaimer (SPEC guardrail 3 — exact wording) */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-src-complaints/50 bg-panel-raised p-3.5 text-small text-fog">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-src-complaints" />
          <p>{sources.consumerComplaints?.legalDisclaimer ?? COMPLAINTS_DISCLAIMER_PTBR}</p>
        </div>
      </div>
    </section>
  );
}
