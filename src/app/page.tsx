"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BottomNav, type AppTab } from "@/components/BottomNav";
import { CaptureView } from "@/components/CaptureView";
import { CommunityView } from "@/components/CommunityView";
import { DisclaimerGate } from "@/components/DisclaimerGate";
import { LoadingView } from "@/components/LoadingView";
import { PrivacyAndSourcesView } from "@/components/PrivacyAndSourcesView";
import { ResultView } from "@/components/ResultView";
import { BrandMark } from "@/components/ui";
import { getDemoSample, type DemoSampleId } from "@/data/demo_samples";
import { compressImage, ImageCompressionError } from "@/lib/compressImage";
import {
  getDisclaimerState,
  getServerDisclaimerState,
  subscribeDisclaimer,
} from "@/lib/disclaimerStore";
import type { AnalyzeDocumentError, AnalyzeDocumentResponse } from "@/types/analysis";

type AnalyzeFlowState =
  | { step: "capture" }
  | { step: "loading"; stage: "compressing" | "analyzing"; previewUrl: string | null; previewAlt: string }
  | { step: "result"; data: AnalyzeDocumentResponse };

export default function Home() {
  const disclaimer = useSyncExternalStore(subscribeDisclaimer, getDisclaimerState, getServerDisclaimerState);

  const [activeTab, setActiveTab] = useState<AppTab>("analisar");
  const [flow, setFlow] = useState<AnalyzeFlowState>({ step: "capture" });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const revokePreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokePreview();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const cancelInFlight = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    revokePreview();
    setFlow({ step: "capture" });
  };

  const handleEraseNow = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    cancelInFlight();
    setErrorMessage(null);
    showToast("Documento e análise apagados da memória.");
  };

  const handleSelectFile = async (file: File) => {
    setErrorMessage(null);
    revokePreview();
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;
    setFlow({ step: "loading", stage: "compressing", previewUrl, previewAlt: "Prévia da foto enviada" });

    try {
      const compressed = await compressImage(file);
      const controller = new AbortController();
      abortRef.current = controller;
      setFlow({ step: "loading", stage: "analyzing", previewUrl, previewAlt: "Prévia da foto enviada" });

      const form = new FormData();
      form.append("image", compressed.blob, "documento.jpg");

      const response = await fetch("/api/analyze-document", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const payload = (await response.json()) as AnalyzeDocumentResponse | AnalyzeDocumentError;

      if (!response.ok || "error" in payload) {
        const msg = "error" in payload ? payload.error.messagePtBr : "Não foi possível analisar a foto agora.";
        revokePreview();
        setFlow({ step: "capture" });
        setErrorMessage(msg);
        return;
      }

      revokePreview();
      setFlow({ step: "result", data: payload });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      revokePreview();
      setFlow({ step: "capture" });
      if (error instanceof ImageCompressionError) {
        setErrorMessage(error.messagePtBr);
      } else {
        setErrorMessage("Sem conexão ou erro ao enviar a foto. Tente de novo ou teste um exemplo anônimo.");
      }
    }
  };

  const handleSelectDemo = async (id: DemoSampleId) => {
    setErrorMessage(null);
    revokePreview();
    const sample = getDemoSample(id);
    const controller = new AbortController();
    abortRef.current = controller;

    setFlow({
      step: "loading",
      stage: "analyzing",
      previewUrl: sample?.previewImageDataUri ?? null,
      previewAlt: sample?.previewAltPtBr ?? "Prévia do exemplo anônimo",
    });

    try {
      const response = await fetch("/api/analyze-document", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ demoSampleId: id }),
        signal: controller.signal,
      });
      const payload = (await response.json()) as AnalyzeDocumentResponse | AnalyzeDocumentError;

      if (!response.ok || "error" in payload) {
        const msg = "error" in payload ? payload.error.messagePtBr : "Não foi possível carregar o exemplo agora.";
        setFlow({ step: "capture" });
        setErrorMessage(msg);
        return;
      }

      setFlow({ step: "result", data: payload });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFlow({ step: "capture" });
      setErrorMessage("Erro ao carregar o exemplo. Tente de novo em instantes.");
    }
  };

  /* Before hydration: neutral splash so the app is never flashed behind the disclaimer gate. */
  if (disclaimer === "unknown") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-5">
        <BrandMark size={52} />
        <p className="text-small text-fog">Carregando Lê AÍ...</p>
      </main>
    );
  }

  /* Guardrail 1: blocking disclaimer gate until accepted. */
  if (disclaimer === "pending") {
    return <DisclaimerGate />;
  }

  return (
    <main className="flex flex-1 flex-col">
      {activeTab === "analisar" ? (
        flow.step === "capture" ? (
          <CaptureView
            onSelectFile={handleSelectFile}
            onSelectDemo={handleSelectDemo}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
          />
        ) : flow.step === "loading" ? (
          <LoadingView
            previewUrl={flow.previewUrl}
            previewAlt={flow.previewAlt}
            stage={flow.stage}
            onCancel={cancelInFlight}
          />
        ) : (
          <ResultView
            result={flow.data}
            onBack={() => {
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
              setFlow({ step: "capture" });
            }}
            onEraseNow={handleEraseNow}
          />
        )
      ) : activeTab === "comunidade" ? (
        <CommunityView />
      ) : (
        <PrivacyAndSourcesView
          onEraseLocalData={(alsoReset) => {
            cancelInFlight();
            setErrorMessage(null);
            showToast(alsoReset ? "Dados locais e aviso inicial apagados." : "Dados locais apagados deste celular.");
          }}
        />
      )}

      <BottomNav
        activeTab={activeTab}
        onSelect={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-24 z-50 mx-auto w-[calc(100%-2.5rem)] max-w-[23rem] rounded-full bg-lime px-5 py-3 text-center text-small font-semibold text-ink shadow-xl animate-toast"
        >
          {toast}
        </div>
      ) : null}
    </main>
  );
}
