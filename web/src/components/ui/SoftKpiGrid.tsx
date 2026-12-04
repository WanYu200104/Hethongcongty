"use client";

import type { ReactNode } from "react";

export type KpiItem = {
  label: string;
  /** Rendered large — pass a string/number or a <VND/> node. */
  value: ReactNode;
  /** Muted caption under the value. */
  sub?: string;
  /** 0–100: when set, replaces `sub` with a 4px progress bar + caption. */
  progress?: number;
  progressCaption?: string;
};

export function KpiCard({ item }: { item: KpiItem }) {
  return (
    /* Container query: the value font scales with THIS card's width
       (not the viewport), so long amounts always fit on one line.
       Sizing math (Be Vietnam Pro SemiBold, glyph advances measured from
       the shipped woff2: digits 0.415–0.716em, "." 0.319em, ₫ 0.621em;
       the ₫ companion span is 0.6em + ml-1 4px; U+202F ~0.25em of it):
       "858.175.000 ₫" = 6.385em digits+dots + 0.523em companion + 4px
       ≈ 6.91×fontSize + 4px (≈225px at 32px). Shell: content =
       viewport − 356px; 5-col card = (content − 64)/5, content box =
       card − 48px (p-6). 10cqw is TOO tight at 1280px (card 172px →
       font 17.2px, text ~123px vs 124px box — ~1px margin, and it
       overflows if the U+202F fallback renders wide), so 9cqw:
       1280px → 172px / 15.5px / ~111px < 124px; 1366px → 189px /
       17.0px / ~122px < 141px; 1536px → 223px / 20.1px / ~143px <
       175px; 1920px → 300px / 27px / ~191px < 252px. `whitespace-nowrap`
       stays so ₫ never drops to a new line; U+202F (no-break) in the
       formatters. */
    <div className="soft-panel flex min-h-[136px] flex-col justify-between rounded-[22px] p-6 [container-type:inline-size]">
      <p className="text-[13.5px] font-medium text-[var(--ink-secondary)]">{item.label}</p>
      <p className="tnum whitespace-nowrap text-[min(32px,9cqw)] font-semibold leading-none text-[var(--ink-primary)]">
        {item.value}
      </p>
      {item.progress !== undefined ? (
        <div>
          <div
            className="h-1 overflow-hidden rounded-full bg-[var(--surface-track)]"
            role="progressbar"
            aria-valuenow={Math.round(item.progress)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full transition-[width] duration-500 ease-[var(--ease-snap)]"
              style={{
                width: `${Math.max(0, Math.min(100, item.progress))}%`,
                background: "var(--accent-gradient)",
              }}
            />
          </div>
          {item.progressCaption && (
            <p className="mt-2 text-[13px] text-[var(--ink-muted)]">{item.progressCaption}</p>
          )}
        </div>
      ) : item.sub !== undefined ? (
        <p className="text-[13px] text-[var(--ink-muted)]">{item.sub}</p>
      ) : (
        <span aria-hidden="true" />
      )}
    </div>
  );
}

/* Soft KPI grid — 1 / 2 / 4 columns, gap-4. Cards are rounded-[22px]
   soft panels, p-6, min-h-[136px], three rows: label / value / sub-or-progress. */
export default function SoftKpiGrid({ items }: { items: KpiItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <KpiCard key={item.label} item={item} />
      ))}
    </div>
  );
}
