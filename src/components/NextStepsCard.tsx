"use client";

import { useState } from "react";
import { Check, Copy, Phone } from "lucide-react";
import { ExternalLink, SectionTitle, telHref } from "@/components/ui";
import type { ActionStep } from "@/types/analysis";

interface NextStepsCardProps {
  steps: readonly ActionStep[];
  copyableSummary: string;
  referralNotice: string;
}

export function NextStepsCard({ steps, copyableSummary, referralNotice }: NextStepsCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyableSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <section aria-labelledby="next-steps-heading" className="space-y-4">
      <SectionTitle id="next-steps-heading">Próximos passos</SectionTitle>

      <div className="card-paper space-y-4 p-5">
        <ol className="space-y-3">
          {steps.map((step, index) => (
            <li key={`${step.title}-${index}`} className="rounded-2xl bg-card/70 p-4 space-y-2">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-panel text-small font-semibold text-lime">
                  {index + 1}
                </span>
                <div className="space-y-1">
                  <h3 className="font-semibold text-ink">{step.title}</h3>
                  <p className="text-small text-ink-muted">{step.description}</p>
                </div>
              </div>

              {step.phone || step.url ? (
                <div className="flex flex-wrap items-center gap-2 pl-10 pt-1">
                  {step.phone ? (
                    <a
                      href={telHref(step.phone)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-panel px-3.5 py-2 text-small font-medium text-lime tap-target"
                    >
                      <Phone aria-hidden className="size-4" />
                      Ligar {step.phone}
                    </a>
                  ) : null}
                  {step.url ? (
                    <ExternalLink
                      href={step.url}
                      className="rounded-full bg-paper px-3.5 py-2 text-small font-medium text-ink tap-target"
                    >
                      {step.institutionName ?? "Abrir site oficial"}
                    </ExternalLink>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ol>

        <button type="button" onClick={handleCopy} className="btn-primary w-full text-body">
          {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          {copied ? "Resumo copiado!" : "Copiar resumo para levar ao Procon / Defensoria"}
        </button>

        <p className="text-small text-ink-muted">{referralNotice}</p>
      </div>
    </section>
  );
}
