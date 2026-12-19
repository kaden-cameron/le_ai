import caseStudiesData from "@/data/case_studies.json";
import type { CaseStudiesFile, CommunityComment, CommunityIssue } from "@/types/analysis";

/* ═══════════════════════════════════════════════════════════════════════
 * Local-first community board (SPEC §7.3). For the $0 prototype, new
 * comments live only in this browser's localStorage, on top of the seeded
 * discussions. The CommunityRepository interface lets a real database
 * replace this later without touching the UI.
 * ═══════════════════════════════════════════════════════════════════════ */

export const COMMUNITY_STORAGE_KEY = "le_ai_community_v1";
export const COMMENT_MIN_LENGTH = 3;
export const COMMENT_MAX_LENGTH = 500;

/** Fixed author labels, so nobody is asked to type a name. */
export const AUTHOR_LABELS = ["Vizinho(a) de Perus", "Morador(a) da Zona Noroeste", "Trabalhador(a) da região"] as const;
export type AuthorLabel = (typeof AUTHOR_LABELS)[number];

export interface CommunitySnapshot {
  issues: readonly CommunityIssue[];
  helpfulIds: ReadonlySet<string>;
  localCommentCount: number;
}

export type AddCommentResult = { ok: true; comment: CommunityComment } | { ok: false; messagePtBr: string };

export interface CommunityRepository {
  getSnapshot(): CommunitySnapshot;
  getServerSnapshot(): CommunitySnapshot;
  subscribe(listener: () => void): () => void;
  addComment(issueId: string, text: string, authorLabel: AuthorLabel): AddCommentResult;
  toggleHelpful(commentId: string): void;
  clear(): void;
}

interface StoredState {
  version: 1;
  comments: Record<string, CommunityComment[]>;
  helpful: string[];
}

const EMPTY_STATE: StoredState = { version: 1, comments: {}, helpful: [] };

/**
 * Returns a pt-BR warning if the text looks like it contains personal data
 * (CPF, phone, bank account, e-mail), otherwise null.
 */
export function findPersonalDataWarning(text: string): string | null {
  if (/[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(text)) {
    return "Parece que há um e-mail no texto. Não publique dados de contato.";
  }
  for (const match of text.matchAll(/\d[\d\s().\-/]{6,}\d/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length >= 8) {
      return "Parece que há um número longo no texto (CPF, telefone, conta ou CEP). Não publique seu CPF, telefone ou nome completo de terceiros.";
    }
  }
  return null;
}

function isComment(value: unknown): value is CommunityComment {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.id === "string" &&
    typeof c.authorLabel === "string" &&
    typeof c.text === "string" &&
    typeof c.createdAt === "string" &&
    typeof c.helpfulCount === "number"
  );
}

function parseStoredState(raw: string | null): StoredState {
  if (!raw) return EMPTY_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    if (parsed?.version !== 1 || typeof parsed.comments !== "object" || !Array.isArray(parsed.helpful)) return EMPTY_STATE;
    const comments: Record<string, CommunityComment[]> = {};
    for (const [issueId, list] of Object.entries(parsed.comments ?? {})) {
      if (Array.isArray(list)) comments[issueId] = list.filter(isComment).map((c) => ({ ...c, isSeed: false }));
    }
    return { version: 1, comments, helpful: parsed.helpful.filter((id): id is string => typeof id === "string") };
  } catch {
    return EMPTY_STATE;
  }
}

function buildSnapshot(seeds: readonly CommunityIssue[], state: StoredState): CommunitySnapshot {
  const helpfulIds = new Set(state.helpful);
  const issues = seeds.map((issue) => ({
    ...issue,
    comments: [...issue.comments, ...(state.comments[issue.id] ?? [])].map((comment) => ({
      ...comment,
      helpfulCount: comment.helpfulCount + (helpfulIds.has(comment.id) ? 1 : 0),
    })),
  }));
  const localCommentCount = Object.values(state.comments).reduce((sum, list) => sum + list.length, 0);
  return { issues, helpfulIds, localCommentCount };
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function createCommunityStore(
  getStorage: () => Storage | null,
  seeds: readonly CommunityIssue[],
  now: () => Date = () => new Date(),
): CommunityRepository {
  const listeners = new Set<() => void>();
  const serverSnapshot = buildSnapshot(seeds, EMPTY_STATE);
  let cachedRaw: string | null | undefined;
  let cachedSnapshot = serverSnapshot;

  const readRaw = (): string | null => {
    try {
      return getStorage()?.getItem(COMMUNITY_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  };

  const getSnapshot = (): CommunitySnapshot => {
    const raw = readRaw();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedSnapshot = buildSnapshot(seeds, parseStoredState(raw));
    }
    return cachedSnapshot;
  };

  const write = (state: StoredState | null): void => {
    try {
      const storage = getStorage();
      if (state) storage?.setItem(COMMUNITY_STORAGE_KEY, JSON.stringify(state));
      else storage?.removeItem(COMMUNITY_STORAGE_KEY);
    } catch {
      /* storage full or blocked (private mode): keep working in memory for this render */
    }
    listeners.forEach((listener) => listener());
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === COMMUNITY_STORAGE_KEY) listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot,
    getServerSnapshot: () => serverSnapshot,

    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },

    addComment(issueId, text, authorLabel) {
      const clean = text.replace(/\s+/g, " ").trim();
      if (!seeds.some((issue) => issue.id === issueId)) {
        return { ok: false, messagePtBr: "Esse assunto não existe mais." };
      }
      if (clean.length < COMMENT_MIN_LENGTH) {
        return { ok: false, messagePtBr: "Escreva um pouco mais para ajudar seus vizinhos." };
      }
      if (clean.length > COMMENT_MAX_LENGTH) {
        return { ok: false, messagePtBr: `Use no máximo ${COMMENT_MAX_LENGTH} caracteres.` };
      }
      const warning = findPersonalDataWarning(clean);
      if (warning) return { ok: false, messagePtBr: warning };

      const label = (AUTHOR_LABELS as readonly string[]).includes(authorLabel) ? authorLabel : AUTHOR_LABELS[0];
      const comment: CommunityComment = {
        id: newId(),
        authorLabel: label,
        text: clean,
        createdAt: now().toISOString(),
        helpfulCount: 0,
        isSeed: false,
      };
      const state = parseStoredState(readRaw());
      write({ ...state, comments: { ...state.comments, [issueId]: [...(state.comments[issueId] ?? []), comment] } });
      return { ok: true, comment };
    },

    toggleHelpful(commentId) {
      const state = parseStoredState(readRaw());
      const helpful = state.helpful.includes(commentId)
        ? state.helpful.filter((id) => id !== commentId)
        : [...state.helpful, commentId];
      write({ ...state, helpful });
    },

    clear() {
      write(null);
    },
  };
}

const seedIssues = (caseStudiesData as CaseStudiesFile).communityIssues;

export const communityStore: CommunityRepository = createCommunityStore(
  () => (typeof window === "undefined" ? null : window.localStorage),
  seedIssues,
);
