"use client";

import { useRef } from "react";
import { AlertCircle, Camera, ChevronRight, FileText, Image as ImageIcon, ShieldAlert, Sparkles } from "lucide-react";
import { DEMO_SAMPLES, type DemoSampleId } from "@/data/demo_samples";
import { BrandMark, ScreenHeader, StatusChip } from "@/components/ui";
import { LEGAL_FOOTER_PTBR } from "@/types/analysis";

interface CaptureViewProps {
  onSelectFile: (file: File) => void;
  onSelectDemo: (id: DemoSampleId) => void;
  errorMessage: string | null;
  onDismissError: () => void;
}

export function CaptureView({ onSelectFile, onSelectDemo, errorMessage, onDismissError }: CaptureViewProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onSelectFile(file);
  };

  return (
    <div className="flex flex-1 flex-col gap-5 pb-nav animate-fade-in">
      <ScreenHeader
        title="Lê AÍ"
        subtitle="Entenda seus direitos. Proteja seu lar."
        leading={<BrandMark size={44} />}
        actions={<StatusChip tone="dark">Gratuito · Perus</StatusChip>}
      />

      <div className="space-y-4 px-5">
        {errorMessage ? (
          <div role="alert" className="card-paper flex items-start gap-3 border-2 border-risk-high p-4 animate-slide-up">
            <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-risk-high-ink" />
            <div className="flex-1 space-y-1">
              <p className="font-semibold text-risk-high-ink">Não foi possível analisar</p>
              <p className="text-small text-ink">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-full bg-bubble px-3 py-1.5 text-small font-medium text-ink tap-target"
            >
              Fechar
            </button>
          </div>
        ) : null}

        {/* Privacy nudge banner (SPEC guardrail 6) */}
        <div className="panel flex items-start gap-3.5 p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
            <ShieldAlert aria-hidden className="size-5" />
          </span>
          <div className="space-y-0.5">
            <p className="text-small font-semibold text-lime">Dica de privacidade</p>
            <p className="text-small text-snow">
              Dica de privacidade: cubra seu CPF, RG ou dados bancários antes de tirar a foto.
            </p>
          </div>
        </div>

        {/* Main capture card */}
        <section className="card-paper space-y-3.5 p-5">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-ink">Fotografe um documento</h2>
            <p className="text-small text-ink-muted">
              Contrato, proposta de cartão, conta de luz ou água, aviso de corte ou aluguel.
            </p>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Tirar foto do documento com a câmera traseira"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Escolher foto do documento na galeria"
          />

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="btn-primary w-full text-body"
          >
            <Camera aria-hidden className="size-5" />
            Tirar Foto do Documento
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="btn-secondary w-full text-body"
          >
            <ImageIcon aria-hidden className="size-5" />
            Escolher da Galeria
          </button>

          <p className="text-center text-small text-ink-muted">
            Processamento só na memória · 0 segundos salvos nos nossos servidores.
          </p>
        </section>

        {/* 1-tap anonymized demo samples */}
        <section aria-labelledby="demos-heading" className="panel space-y-3.5 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden className="size-5 text-lime" />
              <h2 id="demos-heading" className="text-lg font-medium text-snow">
                Ou teste com um exemplo anônimo
              </h2>
            </div>
            <span className="text-small text-fog-dark">1 toque</span>
          </div>

          <div className="space-y-2.5">
            {DEMO_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectDemo(sample.id)}
                className="flex w-full items-center gap-3.5 rounded-[1.25rem] bg-panel-raised p-3.5 text-left transition-colors hover:bg-graphite-deep active:scale-[0.99] tap-target"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink">
                  <FileText aria-hidden className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-snow">{sample.chipLabel}</p>
                  <p className="line-clamp-2 text-small text-fog-dark">{sample.description}</p>
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-lime" />
              </button>
            ))}
          </div>
        </section>

        <footer className="px-2 pt-1 text-center text-small text-fog">
          {LEGAL_FOOTER_PTBR}
        </footer>
      </div>
    </div>
  );
}
