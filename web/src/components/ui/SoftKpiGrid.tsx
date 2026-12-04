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
    <div className="soft-panel flex min-h-[136px] flex-col justify-between rounded-[22px] p-6">
      <p className="text-[13.5px] font-medium text-[var(--ink-secondary)]">{item.label}</p>
      <p className="tnum whitespace-nowrap text-[32px] font-semibold leading-none text-[var(--ink-primary)]">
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
