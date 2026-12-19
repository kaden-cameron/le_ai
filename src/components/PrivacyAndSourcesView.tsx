"use client";

import { useState, useSyncExternalStore } from "react";
import { Database, ShieldCheck, Trash2 } from "lucide-react";
import legalRulesData from "@/data/legal_rules.json";
import { LegalFooter, ScreenHeader, SectionTitle, StatusChip } from "@/components/ui";
import { communityStore } from "@/lib/communityStore";
import { resetDisclaimer } from "@/lib/disclaimerStore";
import { COMPLAINTS_SNAPSHOT_META } from "@/lib/sourceMatcher";
import type { LegalRulesFile } from "@/types/analysis";
import { LEGAL_FOOTER_PTBR } from "@/types/analysis";

const LEGAL_META = legalRulesData as LegalRulesFile;

const LIFECYCLE_QA = [
  {
    q: "Onde vai a imagem do documento?",
    a: "Enviada temporariamente em memória para o servidor da aplicação (Vercel) e processada pela API do Google Gemini apenas para leitura do texto.",
  },
  {
    q: "Quem tem acesso?",
    a: "A equipe Lê AÍ não armazena nem visualiza seus documentos. Como este é um protótipo experimental usando API gratuita de IA, recomendamos cobrir CPF, RG, endereço completo e dados bancários antes de fotografar.",
  },
  {
    q: "Por quanto tempo fica guardado?",
    a: "0 segundos nos nossos servidores (nenhum banco de dados de documentos). No seu celular, o resultado fica apenas na memória da aba atual.",
  },
  {
    q: "Como posso apagar?",
    a: "Toque em “Apagar agora” no topo do resultado, feche a aba do navegador, ou use o botão abaixo para limpar também os dados locais deste celular.",
  },
] as const;

const DATA_SOURCES = [
  {
    name: "BrasilAPI (Receita Federal — CNPJ)",
    mode: "Ao vivo",
    detail: "Consulta situação cadastral, tempo de abertura e atividade (CNAE) da empresa citada no documento.",
  },
  {
    name: "Banco Central do Brasil (BCB SGS 25477)",
    mode: "Ao vivo",
    detail: "Taxa média mensal do cartão de crédito rotativo para comparar com a proposta fotografada.",
  },
  {
    name: COMPLAINTS_SNAPSHOT_META.sourceName,
    mode: COMPLAINTS_SNAPSHOT_META.snapshotPeriod,
    detail: COMPLAINTS_SNAPSHOT_META.methodologyNote,
  },
  {
    name: "Planalto (CDC, Código Civil, Lei do Inquilinato, Lei 14.300/2022)",
    mode: `Revisado em ${LEGAL_META.lastReviewed}`,
    detail: "Textos oficiais de legislação federal separados das demais fontes.",
  },
  {
    name: "ANEEL REN nº 1.000/2021, Procon-SP e Defensoria Pública SP",
    mode: `Revisado em ${LEGAL_META.lastReviewed}`,
    detail: "Regras de serviços essenciais e canais públicos gratuitos de orientação.",
  },
] as const;

interface PrivacyAndSourcesViewProps {
  onEraseLocalData: (alsoResetDisclaimer: boolean) => void;
}

export function PrivacyAndSourcesView({ onEraseLocalData }: PrivacyAndSourcesViewProps) {
  const [alsoResetDisclaimer, setAlsoResetDisclaimer] = useState(false);
  const community = useSyncExternalStore(
    communityStore.subscribe,
    communityStore.getSnapshot,
    communityStore.getServerSnapshot,
  );

  const handleClear = () => {
    communityStore.clear();
    if (alsoResetDisclaimer) resetDisclaimer();
    onEraseLocalData(alsoResetDisclaimer);
  };

  return (
    <div className="flex flex-1 flex-col gap-6 pb-nav animate-fade-in">
      <ScreenHeader
        title="Privacidade"
        subtitle="Transparência sobre seus dados e as fontes usadas pelo Lê AÍ."
      />

      <div className="space-y-6 px-5">
        {/* Data lifecycle Q&A (SPEC guardrail 6) */}
        <section aria-labelledby="lifecycle-heading" className="space-y-3">
          <SectionTitle id="lifecycle-heading">Seus dados passo a passo</SectionTitle>
          <div className="space-y-2.5">
            {LIFECYCLE_QA.map(({ q, a }) => (
              <article key={q} className="card space-y-1.5 p-4">
                <h3 className="font-semibold text-ink">{q}</h3>
                <p className="text-small text-ink-muted">{a}</p>
              </article>
            ))}
          </div>
        </section>

        {/* One-tap clear local data */}
        <section aria-labelledby="clear-heading" className="card-paper space-y-4 p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-panel text-lime">
              <Trash2 aria-hidden className="size-5" />
            </span>
            <div className="space-y-0.5">
              <h2 id="clear-heading" className="font-semibold text-ink">
                Apagar dados locais deste celular
              </h2>
              <p className="text-small text-ink-muted">
                Remove a análise atual da memória e {community.localCommentCount} comentário(s) local(is) da aba Comunidade.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 text-small text-ink tap-target">
            <input
              type="checkbox"
              checked={alsoResetDisclaimer}
              onChange={(event) => setAlsoResetDisclaimer(event.target.checked)}
              className="size-5 accent-panel"
            />
            <span>Também pedir novamente o aviso inicial na próxima tela</span>
          </label>

          <button type="button" onClick={handleClear} className="btn-primary w-full">
            <Trash2 aria-hidden className="size-5" />
            Apagar todos os dados locais
          </button>
        </section>

        {/* Verified Data Sources & Freshness Registry */}
        <section aria-labelledby="registry-heading" className="space-y-3">
          <SectionTitle id="registry-heading">Fontes e atualização</SectionTitle>
          <div className="panel space-y-3 p-5">
            <div className="flex items-center gap-2.5">
              <Database aria-hidden className="size-5 text-lime" />
              <p className="text-small font-medium text-snow">
                Sem raspagem não autorizada (no scraping) — somente APIs públicas e dados abertos.
              </p>
            </div>

            <ul className="space-y-2.5">
              {DATA_SOURCES.map((source) => (
                <li key={source.name} className="rounded-2xl bg-panel-raised p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-snow">{source.name}</p>
                    <StatusChip tone="lime" dot={false}>
                      {source.mode}
                    </StatusChip>
                  </div>
                  <p className="text-small text-fog">{source.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* $0 Experimental Notice */}
        <section className="panel space-y-2 p-5">
          <div className="flex items-center gap-2 text-lime">
            <ShieldCheck aria-hidden className="size-5" />
            <h2 className="font-semibold">Protótipo gratuito ($0) · Team K-MAP</h2>
          </div>
          <p className="text-small text-fog">
            O Lê AÍ roda sem custo usando camada gratuita de hospedagem e IA, APIs públicas brasileiras, arquivos locais e
            a voz do próprio navegador. Foi pensado para interesse público e parcerias comunitárias ou municipais em Perus
            e São Paulo.
          </p>
        </section>
      </div>

      <LegalFooter>{LEGAL_FOOTER_PTBR}</LegalFooter>
    </div>
  );
}
