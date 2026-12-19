import type { ReactNode } from "react";
import { ArrowLeft, ExternalLink as ExternalLinkIcon } from "lucide-react";

/* Small shared building blocks that follow the reference design language. */

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <rect width="64" height="64" rx="18" fill="#2B2E35" />
      <path d="M19 13h17l9 9v28a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3z" fill="#CED2D7" />
      <path d="M36 13v9h9" fill="#F6F7F8" />
      <path d="M22 29h13M22 35h16M22 41h9" stroke="#4A4F57" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="44" cy="45" r="10" fill="#EEFF1A" />
      <path d="M39.6 45.2l3 3 5.6-6" fill="none" stroke="#1D2026" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface ScreenHeaderProps {
  title: string;
  subtitle?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  leading?: ReactNode;
}

/** Round back button + pill actions on one row, then a large light title (reference header). */
export function ScreenHeader({ title, subtitle, onBack, backLabel = "Voltar", actions, leading }: ScreenHeaderProps) {
  return (
    <header className="space-y-5 px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
      <div className="flex min-h-12 items-center justify-between gap-3">
        {onBack ? (
          <button type="button" onClick={onBack} className="icon-btn" aria-label={backLabel}>
            <ArrowLeft aria-hidden className="size-5" />
          </button>
        ) : (
          (leading ?? <span />)
        )}
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      <div className="space-y-1.5">
        <h1 className="text-[2.5rem] font-light leading-[1.05] tracking-tight text-snow">{title}</h1>
        {subtitle ? <div className="text-lg font-light text-fog">{subtitle}</div> : null}
      </div>
    </header>
  );
}

type ChipTone = "lime" | "coral" | "neutral" | "dark" | "green" | "amber";

const CHIP_TONES: Record<ChipTone, { box: string; dot: string }> = {
  lime: { box: "bg-lime-soft text-ink", dot: "bg-lime-dot" },
  green: { box: "bg-risk-low-soft text-ink", dot: "bg-lime-dot" },
  amber: { box: "bg-risk-moderate-soft text-ink", dot: "bg-ink" },
  coral: { box: "bg-risk-high-soft text-risk-high-ink", dot: "bg-risk-high-ink" },
  neutral: { box: "bg-bubble text-ink", dot: "bg-ink-muted" },
  dark: { box: "bg-panel text-snow", dot: "bg-lime" },
};

/** Status pill with a leading dot ("• Invited" in the reference). */
export function StatusChip({ tone = "lime", children, dot = true }: { tone?: ChipTone; children: ReactNode; dot?: boolean }) {
  const t = CHIP_TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-small font-medium ${t.box}`}>
      {dot ? <span aria-hidden className={`size-1.5 rounded-full ${t.dot}`} /> : null}
      {children}
    </span>
  );
}

export function SectionTitle({ children, aside, id }: { children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1">
      <h2 id={id} className="text-2xl font-light tracking-tight text-snow">
        {children}
      </h2>
      {aside}
    </div>
  );
}

export function ExternalLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 underline decoration-1 underline-offset-4 ${className}`}
    >
      {children}
      <ExternalLinkIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

/** "0800 773 4340" → "tel:08007734340" */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function LegalFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="mx-5 rounded-[1.5rem] border border-line px-4 py-4 text-center text-small text-fog">
      {children}
    </footer>
  );
}
