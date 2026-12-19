"use client";

import { Camera, ShieldCheck, Users } from "lucide-react";

export type AppTab = "analisar" | "comunidade" | "privacidade";

const TABS: readonly { id: AppTab; label: string; icon: typeof Camera }[] = [
  { id: "analisar", label: "Analisar", icon: Camera },
  { id: "comunidade", label: "Comunidade", icon: Users },
  { id: "privacidade", label: "Privacidade", icon: ShieldCheck },
];

interface BottomNavProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
}

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2"
    >
      <div className="panel flex items-center justify-between gap-1.5 rounded-full p-1.5 shadow-[0_18px_40px_-12px_rgb(20_22_27/0.75)]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-3 text-small font-medium transition-colors tap-target ${
                active ? "bg-lime text-ink font-semibold" : "text-fog hover:bg-panel-raised hover:text-snow"
              }`}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
