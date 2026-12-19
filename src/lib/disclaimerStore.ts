import { DISCLAIMER_STORAGE_KEY } from "@/types/analysis";

/* Disclaimer consent (guardrail 1), as an external store for useSyncExternalStore. */

export type DisclaimerState = "unknown" | "pending" | "accepted";

const listeners = new Set<() => void>();
/** Used only when localStorage is blocked (some private modes): consent lasts for this page view. */
let acceptedInMemory = false;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent): void {
  if (event.key === null || event.key === DISCLAIMER_STORAGE_KEY) notify();
}

export function subscribeDisclaimer(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getDisclaimerState(): DisclaimerState {
  try {
    if (window.localStorage.getItem(DISCLAIMER_STORAGE_KEY)) return "accepted";
  } catch {
    /* blocked storage */
  }
  return acceptedInMemory ? "accepted" : "pending";
}

/** Before hydration we cannot know: render a neutral splash, never the app. */
export function getServerDisclaimerState(): DisclaimerState {
  return "unknown";
}

export function acceptDisclaimer(): void {
  acceptedInMemory = true;
  try {
    window.localStorage.setItem(DISCLAIMER_STORAGE_KEY, new Date().toISOString());
  } catch {
    /* blocked storage: in-memory consent only */
  }
  notify();
}

export function resetDisclaimer(): void {
  acceptedInMemory = false;
  try {
    window.localStorage.removeItem(DISCLAIMER_STORAGE_KEY);
  } catch {
    /* ignore */
  }
  notify();
}
