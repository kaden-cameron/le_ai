"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronDown, MapPin, MessageCircle, Phone, Search, Send, ThumbsUp, Users } from "lucide-react";
import caseStudiesData from "@/data/case_studies.json";
import localResourcesData from "@/data/local_resources.json";
import { ExternalLink, LegalFooter, ScreenHeader, SectionTitle, StatusChip, telHref } from "@/components/ui";
import {
  AUTHOR_LABELS,
  COMMENT_MAX_LENGTH,
  communityStore,
  type AuthorLabel,
} from "@/lib/communityStore";
import { getLegalRuleById, normalizeText } from "@/lib/sourceMatcher";
import type { CaseStudiesFile, CaseStudyCategory, LocalResourcesFile } from "@/types/analysis";
import { CASE_STUDY_CATEGORY_LABELS_PTBR, LEGAL_FOOTER_PTBR } from "@/types/analysis";

const CASES_FILE = caseStudiesData as CaseStudiesFile;
const RESOURCES = localResourcesData as LocalResourcesFile;

type FilterCategory = "all" | CaseStudyCategory;

const FILTER_OPTIONS: readonly { id: FilterCategory; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "moradia_energia", label: CASE_STUDY_CATEGORY_LABELS_PTBR.moradia_energia },
  { id: "contratos", label: CASE_STUDY_CATEGORY_LABELS_PTBR.contratos },
  { id: "cartoes_credito", label: CASE_STUDY_CATEGORY_LABELS_PTBR.cartoes_credito },
];

export function CommunityView() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<FilterCategory>("all");
  const [openIssueId, setOpenIssueId] = useState<string | null>(CASES_FILE.communityIssues[0]?.id ?? null);
  const [draftText, setDraftText] = useState("");
  const [authorLabel, setAuthorLabel] = useState<AuthorLabel>(AUTHOR_LABELS[0]);
  const [formError, setFormError] = useState<string | null>(null);

  const community = useSyncExternalStore(
    communityStore.subscribe,
    communityStore.getSnapshot,
    communityStore.getServerSnapshot,
  );

  const normalizedQuery = normalizeText(query);
  const filteredCases = CASES_FILE.caseStudies.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (!normalizedQuery) return true;
    const haystack = normalizeText(
      [item.title, item.anonymizedPersona, item.situationPtBr, item.plainLessonPtBr, ...item.tags].join(" "),
    );
    return haystack.includes(normalizedQuery);
  });

  const handleSubmitComment = (issueId: string, event: React.FormEvent) => {
    event.preventDefault();
    const res = communityStore.addComment(issueId, draftText, authorLabel);
    if (!res.ok) {
      setFormError(res.messagePtBr);
      return;
    }
    setFormError(null);
    setDraftText("");
  };

  return (
    <div className="flex flex-1 flex-col gap-6 pb-nav animate-fade-in">
      <ScreenHeader
        title="Comunidade"
        subtitle="Casos ilustrativos de Perus, dúvidas comuns e canais de apoio."
      />

      <div className="space-y-6 px-5">
        {/* Search & category pills */}
        <section aria-labelledby="cases-heading" className="space-y-3.5">
          <SectionTitle id="cases-heading">Casos ilustrativos</SectionTitle>

          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por aluguel, cartão, luz, multa..."
              aria-label="Buscar casos ilustrativos"
              className="w-full rounded-full bg-paper py-3.5 pl-12 pr-4 text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {FILTER_OPTIONS.map((opt) => {
              const active = category === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  aria-pressed={active}
                  className={`shrink-0 rounded-full px-4 py-2 text-small font-medium transition-colors tap-target ${
                    active ? "bg-lime text-ink font-semibold" : "bg-panel text-fog hover:bg-panel-raised"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <p className="text-small text-fog">{CASES_FILE.anonymizationNotice}</p>

          {filteredCases.length === 0 ? (
            <div className="card p-5 text-small text-ink">
              Nenhum caso encontrado para “{query}”. Tente outra palavra ou toque em “Todos”.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCases.map((study) => {
                const legislation = study.legislationIds
                  .map(getLegalRuleById)
                  .filter((item): item is NonNullable<typeof item> => Boolean(item));
                const guidance = study.officialGuidanceIds
                  .map(getLegalRuleById)
                  .filter((item): item is NonNullable<typeof item> => Boolean(item));

                return (
                  <details key={study.id} className="group card overflow-hidden">
                    <summary className="flex items-start justify-between gap-3 p-5 tap-target">
                      <div className="space-y-1.5">
                        <StatusChip tone="neutral" dot={false}>
                          {CASE_STUDY_CATEGORY_LABELS_PTBR[study.category]}
                        </StatusChip>
                        <h3 className="text-lg font-semibold text-ink">{study.title}</h3>
                        <p className="text-small text-ink-muted">{study.anonymizedPersona}</p>
                      </div>
                      <ChevronDown
                        aria-hidden
                        className="mt-1 size-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
                      />
                    </summary>

                    <div className="space-y-4 border-t border-line-dark bg-paper p-5 text-small text-ink">
                      <div className="space-y-1">
                        <p className="font-semibold text-ink">Situação</p>
                        <p className="text-ink-muted">{study.situationPtBr}</p>
                      </div>

                      <div className="rounded-2xl bg-panel p-4 text-snow">
                        <p className="font-semibold text-lime">Em palavras simples</p>
                        <p className="mt-1 text-fog">{study.plainLessonPtBr}</p>
                      </div>

                      {legislation.length > 0 ? (
                        <div className="space-y-1">
                          <p className="font-semibold text-ink">Legislação</p>
                          <ul className="space-y-1 text-ink-muted">
                            {legislation.map((rule) => (
                              <li key={rule.id}>
                                <ExternalLink href={rule.officialUrl} className="text-ink">
                                  {rule.citation}
                                </ExternalLink>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {guidance.length > 0 ? (
                        <div className="space-y-1">
                          <p className="font-semibold text-ink">Orientação Oficial</p>
                          <ul className="space-y-1 text-ink-muted">
                            {guidance.map((rule) => (
                              <li key={rule.id}>
                                <ExternalLink href={rule.officialUrl} className="text-ink">
                                  {rule.citation}
                                </ExternalLink>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {study.complaintsNotePtBr ? (
                        <p className="rounded-xl bg-card p-3 text-ink-muted">{study.complaintsNotePtBr}</p>
                      ) : null}

                      {study.nextSteps.length > 0 ? (
                        <div className="space-y-1.5">
                          <p className="font-semibold text-ink">Próximos passos</p>
                          <ul className="space-y-1.5 text-ink-muted">
                            {study.nextSteps.map((step) => (
                              <li key={step.title}>
                                <span className="font-medium text-ink">{step.title}: </span>
                                {step.description}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </section>

        {/* Common Issues & Comments Board */}
        <section aria-labelledby="board-heading" className="space-y-3.5">
          <SectionTitle
            id="board-heading"
            aside={<StatusChip tone="dark">Modo demonstração local</StatusChip>}
          >
            Dúvidas e relatos
          </SectionTitle>

          <div className="space-y-3">
            {community.issues.map((issue) => {
              const isOpen = openIssueId === issue.id;
              return (
                <article key={issue.id} className="panel overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenIssueId(isOpen ? null : issue.id);
                      setFormError(null);
                    }}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-3 p-5 text-left tap-target"
                  >
                    <div className="space-y-1">
                      <h3 className="font-semibold text-snow">{issue.title}</h3>
                      <p className="text-small text-fog-dark">{issue.descriptionPtBr}</p>
                      <p className="inline-flex items-center gap-1.5 pt-1 text-small text-lime">
                        <MessageCircle aria-hidden className="size-4" />
                        {issue.comments.length} comentário(s)
                      </p>
                    </div>
                    <ChevronDown
                      aria-hidden
                      className={`mt-1 size-5 shrink-0 text-fog transition-transform ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isOpen ? (
                    <div className="space-y-4 border-t border-line px-5 pb-5 pt-4">
                      <ul className="space-y-2.5">
                        {issue.comments.map((comment) => {
                          const voted = community.helpfulIds.has(comment.id);
                          return (
                            <li key={comment.id} className="rounded-2xl bg-panel-raised p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-small">
                                <span className="font-medium text-lime">{comment.authorLabel}</span>
                                {!comment.isSeed ? <span className="text-fog-dark">Salvo neste celular</span> : null}
                              </div>
                              <p className="text-small text-snow">{comment.text}</p>
                              <button
                                type="button"
                                onClick={() => communityStore.toggleHelpful(comment.id)}
                                aria-pressed={voted}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-small font-medium transition-colors tap-target ${
                                  voted ? "bg-lime text-ink" : "bg-panel text-fog hover:text-snow"
                                }`}
                              >
                                <ThumbsUp aria-hidden className="size-3.5" />
                                Útil ({comment.helpfulCount})
                              </button>
                            </li>
                          );
                        })}
                      </ul>

                      <form onSubmit={(event) => handleSubmitComment(issue.id, event)} className="space-y-3">
                        <p className="rounded-xl border border-line bg-panel p-3 text-small text-fog">
                          Não publique seu CPF, telefone ou nome completo de terceiros. Os comentários ficam salvos apenas
                          neste navegador (modo demonstração local).
                        </p>

                        <div className="space-y-1.5">
                          <label htmlFor={`author-${issue.id}`} className="block text-small text-fog">
                            Como aparecer:
                          </label>
                          <select
                            id={`author-${issue.id}`}
                            value={authorLabel}
                            onChange={(event) => setAuthorLabel(event.target.value as AuthorLabel)}
                            className="w-full rounded-2xl bg-panel-raised px-3.5 py-2.5 text-snow"
                          >
                            {AUTHOR_LABELS.map((label) => (
                              <option key={label} value={label}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor={`comment-${issue.id}`} className="sr-only">
                            Escreva uma dica ou relato
                          </label>
                          <textarea
                            id={`comment-${issue.id}`}
                            rows={3}
                            maxLength={COMMENT_MAX_LENGTH}
                            value={draftText}
                            onChange={(event) => {
                              setDraftText(event.target.value);
                              if (formError) setFormError(null);
                            }}
                            placeholder="Escreva uma dica útil para vizinhos de Perus..."
                            className="w-full rounded-2xl bg-paper p-3.5 text-ink placeholder:text-ink-muted"
                          />
                        </div>

                        {formError ? (
                          <p role="alert" className="text-small font-medium text-danger-on-dark">
                            {formError}
                          </p>
                        ) : null}

                        <button type="submit" className="btn-primary w-full min-h-12">
                          <Send aria-hidden className="size-4" />
                          Publicar comentário local
                        </button>
                      </form>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>

        {/* Local Perus Connections Card */}
        <section aria-labelledby="local-heading" className="space-y-4">
          <SectionTitle id="local-heading">Conexão Local — Perus</SectionTitle>

          {/* Official free channels */}
          <div className="card space-y-3.5 p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-panel text-lime">
                <MapPin aria-hidden className="size-4" />
              </span>
              <div>
                <h3 className="font-semibold text-ink">{RESOURCES.officialChannels.groupTitle}</h3>
                <p className="text-small text-ink-muted">{RESOURCES.officialChannels.groupNote}</p>
              </div>
            </div>

            <ul className="space-y-2.5">
              {RESOURCES.officialChannels.items.map((item) => (
                <li key={item.id} className="rounded-2xl bg-paper p-4 space-y-2">
                  <p className="font-semibold text-ink">{item.name}</p>
                  <p className="text-small text-ink-muted">{item.descriptionPtBr}</p>
                  {item.addressHint ? <p className="text-small text-ink-muted">{item.addressHint}</p> : null}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {item.phone ? (
                      <a
                        href={telHref(item.phone)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-panel px-3.5 py-2 text-small font-medium text-lime tap-target"
                      >
                        <Phone aria-hidden className="size-4" />
                        {item.phone}
                      </a>
                    ) : null}
                    {item.url ? (
                      <ExternalLink
                        href={item.url}
                        className="rounded-full bg-card px-3.5 py-2 text-small font-medium text-ink tap-target"
                      >
                        Site oficial
                      </ExternalLink>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Amigos de Perus — clearly labeled non-official */}
          <div className="panel space-y-3.5 p-5">
            <div className="flex items-start gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-ink">
                <Users aria-hidden className="size-4" />
              </span>
              <div>
                <h3 className="font-semibold text-snow">{RESOURCES.communityChannels.groupTitle}</h3>
                <p className="text-small text-fog-dark">{RESOURCES.communityChannels.groupNote}</p>
              </div>
            </div>

            <ul className="space-y-2.5">
              {RESOURCES.communityChannels.items.map((item) => (
                <li key={item.id} className="rounded-2xl bg-panel-raised p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-snow">{item.name}</p>
                    <StatusChip tone="neutral" dot={false}>
                      Não é órgão jurídico
                    </StatusChip>
                  </div>
                  <p className="text-small text-fog">{item.descriptionPtBr}</p>
                  {item.url ? (
                    <ExternalLink href={item.url} className="text-small font-medium text-lime tap-target">
                      Abrir página comunitária
                    </ExternalLink>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <LegalFooter>{LEGAL_FOOTER_PTBR}</LegalFooter>
    </div>
  );
}
