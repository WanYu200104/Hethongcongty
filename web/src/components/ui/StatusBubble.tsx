"use client";

import type { ReactNode } from "react";

export type StatusTone = "green" | "amber" | "red" | "blue" | "purple" | "slate";

const TONES: Record<StatusTone, { bg: string; ink: string; dot: string }> = {
  green: {
    bg: "var(--status-green-bg)",
    ink: "var(--status-green-ink)",
    dot: "var(--status-green-dot)",
  },
  amber: {
    bg: "var(--status-amber-bg)",
    ink: "var(--status-amber-ink)",
    dot: "var(--status-amber-dot)",
  },
  red: {
    bg: "var(--status-red-bg)",
    ink: "var(--status-red-ink)",
    dot: "var(--status-red-dot)",
  },
  blue: {
    bg: "var(--status-blue-bg)",
    ink: "var(--status-blue-ink)",
    dot: "var(--status-blue-dot)",
  },
  purple: {
    bg: "var(--status-purple-bg)",
    ink: "var(--status-purple-ink)",
    dot: "var(--status-purple-dot)",
  },
  slate: {
    bg: "var(--status-slate-bg)",
    ink: "var(--status-slate-ink)",
    dot: "var(--status-slate-dot)",
  },
};

/* Status bubble — inline-flex pill, 6px semantic dot + soft pastel tint. */
export default function StatusBubble({
  tone = "slate",
  children,
  className = "",
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium leading-none ${className}`}
      style={{ background: t.bg, color: t.ink }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: t.dot }}
      />
      {children}
    </span>
  );
}
