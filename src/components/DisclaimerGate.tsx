"use client";

import { useState } from "react";
import { Check, Scale, ShieldAlert, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/ui";
import { acceptDisclaimer } from "@/lib/disclaimerStore";

const POINTS = [
  {
    icon: ShieldCheck,
    title: "O que o Lê AÍ faz",
    text: "Traduz contratos, cartões, contas de luz e avisos de corte para português simples, com contas e fontes oficiais.",
  },
  {
    icon: Scale,
    title: "O que o Lê AÍ NÃO faz",
    text: "Não é advogado, não dá parecer jurídico oficial e não diz se você vai ganhar na justiça.",
  },
  {
    icon: ShieldAlert,
    title: "Como cuidamos da sua foto",
    text: "Processamento apenas na memória, sem salvar em banco de dados. Cubra CPF, RG e dados bancários antes de fotografar.",
  },
] as const;

export function DisclaimerGate() {
  const [checked, setChecked] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="disclaimer-title"
      className="flex flex-1 flex-col justify-between gap-6 px-5 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),2rem)] animate-fade-in"
    >
      <div className="space-y-6">
        <header className="space-y-3">
          <div className="flex items-center gap-3">
            <BrandMark size={48} />
            <div>
              <p className="text-small font-medium text-fog">Team K-MAP · Gratuito</p>
              <h1 id="disclaimer-title" className="text-3xl font-light tracking-tight text-snow">
                Lê <span className="font-semibold text-lime">AÍ</span>
              </h1>
            </div>
          </div>
          <p className="text-lg font-light text-fog">Entenda seus direitos. Proteja seu lar.</p>
        </header>

        <section className="panel space-y-4 p-5">
          <p className="text-small font-medium text-lime">Antes de começar, leia com calma:</p>
          <p className="text-body text-snow">
            O Lê AÍ não é um advogado e não fornece aconselhamento jurídico oficial. As análises são apenas orientação
            informativa para ajudar você a entender documentos e procurar ajuda qualificada.
          </p>

          <ul className="space-y-3 pt-1">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3.5 rounded-2xl bg-panel-raised p-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-ink">
                  <Icon aria-hidden className="size-5" />
                </span>
                <div className="space-y-0.5">
                  <h2 className="font-medium text-snow">{title}</h2>
                  <p className="text-small text-fog">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="card-paper space-y-4 p-5">
        <label className="flex cursor-pointer items-start gap-3.5 tap-target">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="sr-only"
          />
          <span
            aria-hidden
            className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
              checked ? "border-panel bg-panel text-lime" : "border-ink-muted bg-paper text-transparent"
            }`}
          >
            <Check className="size-4 stroke-[3]" />
          </span>
          <span className="text-small font-medium text-ink">
            Entendi que o Lê AÍ é uma ferramenta informativa e não substitui um advogado.
          </span>
        </label>

        <button
          type="button"
          disabled={!checked}
          onClick={() => acceptDisclaimer()}
          className="btn-primary w-full text-body"
        >
          Entendi e concordo · Continuar
        </button>
      </div>
    </div>
  );
}
