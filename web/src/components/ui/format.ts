import { createElement, type ReactNode } from "react";

/* Vietnamese đồng formatting — dot-separated thousands + a narrow
   no-break space (U+202F) before ₫, e.g. "142.842.500 ₫". No locale dependency. */
export function formatVND(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return `0 ₫`;
  const sign = n < 0 ? "-" : "";
  const grouped = Math.abs(Math.round(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${grouped} ₫`;
}

/** Numeric part of a VND amount, without the currency mark. */
export function formatVNDNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "0";
  const sign = n < 0 ? "-" : "";
  const grouped = Math.abs(Math.round(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${grouped}`;
}

export type VNDProps = {
  value: number | null | undefined;
  className?: string;
  /** Class for the smaller muted ₫ companion span. */
  currencyClassName?: string;
};

/* VND amount for KPI tiles: tabular numeric part + a smaller, muted ₫
   companion span. Implemented with createElement so this file stays .ts. */
export function VND({ value, className, currencyClassName }: VNDProps): ReactNode {
  return createElement(
    "span",
    { className: className ? `tnum whitespace-nowrap ${className}` : "tnum whitespace-nowrap" },
    formatVNDNumber(value),
    createElement(
      "span",
      {
        className: currencyClassName ?? "ml-1 text-[0.6em] font-medium text-[var(--ink-muted)]",
        "aria-hidden": true,
      },
      " ₫",
    ),
  );
}
