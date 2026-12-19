"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, Quote } from "lucide-react";
import { StatusChip } from "@/components/ui";
import type { PlainClauseExplanation } from "@/types/analysis";

interface ClauseReviewCardProps {
  clause: PlainClauseExplanation;
  highlighted?: boolean;
}

export function ClauseReviewCard({ clause, highlighted = false }: ClauseReviewCardProps) {
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const activeGlossary = clause.glossary.find((item) => item.term === selectedTerm) ?? null;

  const badgeTone = clause.statusBadge === "Vale revisar com atenção" ? "coral" : "lime";

  return (
    <article className={`${highlighted ? "card-paper" : "card"} space-y-4 p-5`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-ink">{clause.clauseLabel}</h3>
        <StatusChip tone={badgeTone}>{clause.statusBadge}</StatusChip>
      </header>

      {/* Highlighted plain Portuguese box */}
      <div className="rounded-2xl bg-panel p-4 text-snow">
        <p className="text-body leading-relaxed">{clause.plainPortuguese}</p>
        <p className="mt-2.5 border-t border-line pt-2.5 text-small text-fog">
          <span className="font-semibold text-lime">Por que importa: </span>
          {clause.whyItMattersForHomeOrBudget}
        </p>
      </div>

      {/* Collapsible original quote */}
      <details className="group rounded-2xl bg-card-soft/80 p-3.5">
        <summary className="flex items-center justify-between gap-2 text-small font-medium text-ink-muted tap-target">
          <span className="inline-flex items-center gap-2">
            <Quote aria-hidden className="size-4 shrink-0" />
            Texto original encontrado
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <blockquote className="mt-2.5 border-l-2 border-ink-muted/40 pl-3 text-small italic text-ink">
          “{clause.originalQuote}”
        </blockquote>
      </details>

      {/* Mini-glossary chips */}
      {clause.glossary.length > 0 ? (
        <div className="space-y-2.5">
          <p className="inline-flex items-center gap-1.5 text-small font-medium text-ink-muted">
            <BookOpen aria-hidden className="size-4" />
            Mini-Glossário (toque para entender):
          </p>
          <div className="flex flex-wrap gap-2">
            {clause.glossary.map((item) => {
              const active = item.term === selectedTerm;
              return (
                <button
                  key={item.term}
                  type="button"
                  onClick={() => setSelectedTerm(active ? null : item.term)}
                  aria-expanded={active}
                  className={`rounded-full px-3.5 py-2 text-small font-medium transition-colors tap-target ${
                    active ? "bg-panel text-lime" : "bg-bubble text-ink hover:bg-card-soft"
                  }`}
                >
                  {item.term}
                </button>
              );
            })}
          </div>
          {activeGlossary ? (
            <div className="rounded-2xl bg-paper p-3.5 text-small text-ink shadow-sm animate-fade-in">
              <p className="font-semibold text-ink">{activeGlossary.term}</p>
              <p className="mt-1 text-ink-muted">{activeGlossary.simpleExplanation}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Related source citations */}
      {clause.relatedSourceCitations.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 border-t border-line-dark pt-3">
          {clause.relatedSourceCitations.map((citation) => (
            <span key={citation} className="rounded-full bg-paper/80 px-2.5 py-1 text-small text-ink-muted">
              {citation}
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
}
