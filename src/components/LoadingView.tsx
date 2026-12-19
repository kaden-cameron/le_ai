"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { ScreenHeader } from "@/components/ui";

const STEPS = [
  "Comprimindo imagem no seu celular...",
  "Extraindo cláusulas e valores...",
  "Consultando Receita Federal, Banco Central e fontes oficiais...",
  "Traduzindo juridiquês para português simples...",
] as const;

interface LoadingViewProps {
  previewUrl: string | null;
  previewAlt: string;
  stage: "compressing" | "analyzing";
  onCancel: () => void;
}

export function LoadingView({ previewUrl, previewAlt, stage, onCancel }: LoadingViewProps) {
  const [analyzingStep, setAnalyzingStep] = useState(1);

  useEffect(() => {
    if (stage !== "analyzing") return;
    const t0 = window.setTimeout(() => setAnalyzingStep(1), 0);
    const t1 = window.setTimeout(() => setAnalyzingStep(2), 1600);
    const t2 = window.setTimeout(() => setAnalyzingStep(3), 3800);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [stage]);

  const stepIndex = stage === "compressing" ? 0 : analyzingStep;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-nav animate-fade-in">
      <ScreenHeader
        title="Analisando"
        subtitle="Isso leva alguns segundos..."
        onBack={onCancel}
        backLabel="Cancelar análise"
      />

      <div className="space-y-4 px-5">
        {previewUrl ? (
          <div className="card overflow-hidden p-3">
            <div className="relative h-44 w-full overflow-hidden rounded-[1.25rem] bg-panel">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={previewAlt}
                className="h-full w-full object-cover opacity-80 blur-[2px]"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-panel/35">
                <span className="inline-flex items-center gap-2 rounded-full bg-panel px-4 py-2 text-small font-medium text-lime">
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                  Lendo em memória...
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <section aria-live="polite" className="panel space-y-3 p-5">
          <p className="text-small font-medium text-fog-dark">Etapas da verificação</p>
          <ol className="space-y-2.5">
            {STEPS.map((label, index) => {
              const done = index < stepIndex;
              const current = index === stepIndex;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-3.5 rounded-2xl p-3.5 transition-colors ${
                    current ? "bg-panel-raised text-snow" : done ? "bg-panel-raised/60 text-fog" : "text-fog-dark"
                  }`}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
                      done
                        ? "bg-lime text-ink"
                        : current
                          ? "bg-card text-ink animate-pulse-ring"
                          : "border border-line text-fog-dark"
                    }`}
                  >
                    {done ? (
                      <Check aria-hidden className="size-4 stroke-[3]" />
                    ) : current ? (
                      <Loader2 aria-hidden className="size-4 animate-spin" />
                    ) : (
                      <span className="text-small font-medium">{index + 1}</span>
                    )}
                  </span>
                  <span className="text-small font-medium">{label}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <button type="button" onClick={onCancel} className="btn-secondary w-full">
          Cancelar
        </button>
      </div>
    </div>
  );
}
