"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";

type PlaybackState = "idle" | "playing" | "paused";
type SpeedRate = 0.85 | 1;

function subscribeNoop(): () => void {
  return () => {};
}

function getSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

function pickPtBrVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === "pt-br") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("pt")) ??
    null
  );
}

interface AudioSummaryPlayerProps {
  scriptPtBr: string;
}

/** Browser-native pt-BR TTS output only (SPEC guardrail 5: no microphone or speech input). */
export function AudioSummaryPlayer({ scriptPtBr }: AudioSummaryPlayerProps) {
  const supported = useSyncExternalStore(subscribeNoop, getSpeechSupported, () => false);
  const [status, setStatus] = useState<PlaybackState>("idle");
  const [rate, setRate] = useState<SpeedRate>(1);

  useEffect(() => {
    if (!supported) return;
    // Preload voices on browsers that populate them asynchronously.
    window.speechSynthesis.getVoices();
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [supported, scriptPtBr]);

  const speak = (nextRate: SpeedRate) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(scriptPtBr);
    utterance.lang = "pt-BR";
    utterance.rate = nextRate;
    const voice = pickPtBrVoice();
    if (voice) utterance.voice = voice;
    utterance.onend = () => setStatus("idle");
    utterance.onerror = () => setStatus("idle");
    window.speechSynthesis.speak(utterance);
    setStatus("playing");
  };

  const handlePlayOrResume = () => {
    if (!supported) return;
    if (status === "paused") {
      window.speechSynthesis.resume();
      setStatus("playing");
      return;
    }
    speak(rate);
  };

  const handlePause = () => {
    if (!supported || status !== "playing") return;
    window.speechSynthesis.pause();
    setStatus("paused");
  };

  const handleStop = () => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
  };

  const handleRateChange = (nextRate: SpeedRate) => {
    setRate(nextRate);
    if (status === "playing") speak(nextRate);
  };

  return (
    <section aria-label="Ouvir resumo em português" className="panel space-y-3.5 p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
            <Volume2 aria-hidden className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold text-snow">Ouvir resumo em português</h2>
            <p className="text-small text-fog-dark">
              {status === "playing" ? "Lendo em voz alta..." : status === "paused" ? "Pausado" : "Áudio gerado no seu celular"}
            </p>
          </div>
        </div>
      </div>

      {!supported ? (
        <p className="rounded-2xl bg-panel-raised p-3.5 text-small text-fog">
          Seu navegador não oferece leitura em voz alta (TTS). Você pode ler todo o resumo em português simples logo abaixo.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {status === "playing" ? (
              <button type="button" onClick={handlePause} className="btn-primary flex-1 min-h-12 px-4">
                <Pause aria-hidden className="size-4" />
                Pausar
              </button>
            ) : (
              <button type="button" onClick={handlePlayOrResume} className="btn-primary flex-1 min-h-12 px-4">
                <Play aria-hidden className="size-4" />
                {status === "paused" ? "Continuar" : "Ouvir"}
              </button>
            )}

            <button
              type="button"
              onClick={handleStop}
              disabled={status === "idle"}
              className="btn-secondary min-h-12 px-4"
              aria-label="Parar leitura em voz alta"
            >
              <Square aria-hidden className="size-4" />
              Parar
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-full bg-panel-raised p-1">
            <button
              type="button"
              onClick={() => handleRateChange(0.85)}
              aria-pressed={rate === 0.85}
              className={`flex-1 rounded-full py-2 text-small font-medium transition-colors tap-target ${
                rate === 0.85 ? "bg-card text-ink font-semibold" : "text-fog hover:text-snow"
              }`}
            >
              0.85x · Mais devagar
            </button>
            <button
              type="button"
              onClick={() => handleRateChange(1)}
              aria-pressed={rate === 1}
              className={`flex-1 rounded-full py-2 text-small font-medium transition-colors tap-target ${
                rate === 1 ? "bg-card text-ink font-semibold" : "text-fog hover:text-snow"
              }`}
            >
              1.0x · Normal
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
