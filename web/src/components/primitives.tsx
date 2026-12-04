"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/* Shared transition / focus tokens for the new primitives. */
const TRANSITION_FAST = "transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)]";
const TRANSITION_PANEL = "transition-all duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]";
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]";

/* ---------- 1. FilterBar ---------- */
export function FilterBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-3 ${className || ""}`}
    >
      {children}
    </div>
  );
}

/* ---------- 2. VietnameseMonthPicker ---------- */
export type MonthValue = { year: number; month: number }; // month 1-12

function shiftMonth(v: MonthValue, delta: number): MonthValue {
  const d = new Date(v.year, v.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      {direction === "left" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
    </svg>
  );
}

export function VietnameseMonthPicker({
  value,
  onChange,
}: {
  value: MonthValue;
  onChange: (v: MonthValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.year);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open ]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  return (
    <div ref={ref} className="relative inline-block">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Tháng trước"
          onClick={() => onChange(shiftMonth(value, -1))}
          className={`flex h-10 w-10 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
        >
          <Chevron direction="left" />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setViewYear(value.year);
            setOpen((v) => !v);
          }}
          className={`min-w-[8.5rem] rounded-md px-2 py-2 text-center text-[14px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] ${TRANSITION_FAST} ${FOCUS_RING}`}
        >
          Tháng {value.month}, {value.year}
        </button>
        <button
          type="button"
          aria-label="Tháng sau"
          onClick={() => onChange(shiftMonth(value, 1))}
          className={`flex h-10 w-10 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
        >
          <Chevron direction="right" />
        </button>
      </div>
      {open && (
        <div
          role="dialog"
          aria-label="Chọn tháng"
          className={`absolute left-0 top-[calc(100%+4px)] z-30 w-64 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 shadow-[0_8px_24px_rgba(24,20,16,0.12)] ${TRANSITION_PANEL}`}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setViewYear((y) => y - 1)}
              className={`flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
            >
              <Chevron direction="left" />
            </button>
            <span className="text-[13.5px] font-medium tabular-nums text-[var(--ink-primary)]">
              {viewYear}
            </span>
            <button
              type="button"
              aria-label="Năm sau"
              onClick={() => setViewYear((y) => y + 1)}
              className={`flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
            >
              <Chevron direction="right" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const isSelected = viewYear === value.year && m === value.month;
              const isCurrent = viewYear === currentYear && m === currentMonth;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    onChange({ year: viewYear, month: m });
                    setOpen(false);
                  }}
                  className={`rounded-md px-2 py-2 text-center text-[13px] tabular-nums ${TRANSITION_FAST} ${FOCUS_RING} ${
                    isSelected
                      ? "bg-[var(--accent)] font-medium text-white"
                      : isCurrent
                        ? "border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Thg {m}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 3. LedgerMetricStrip ---------- */
export type LedgerMetricItem = { label: string; value: string; sub?: string };

export function LedgerMetricStrip({ items }: { items: LedgerMetricItem[] }) {
  return (
    <div className="flex flex-wrap divide-x divide-[var(--border-subtle)]">
      {items.map((it) => (
        <div key={it.label} className="min-w-0 px-4 first:pl-0 last:pr-0">
          <div className="text-xs text-[var(--ink-muted)]">{it.label}</div>
          <div className="mt-0.5 whitespace-nowrap text-[22px] font-semibold tabular-nums leading-tight text-[var(--ink-primary)]">
            {it.value}
          </div>
          {it.sub && (
            <div className="mt-0.5 text-xs text-[var(--ink-muted)]">{it.sub}</div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- 3b. VND formatting + Executive KPI grid ---------- */

/** Format a VND amount with a narrow no-break space before ₫, e.g. "142.842.500 ₫". */
export function formatVND(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "0\u202f₫";
  return `${Math.round(n).toLocaleString("vi-VN")}\u202f₫`;
}

export type KpiPanelItem = {
  label: string;
  value: string;
  sub?: ReactNode;
  tone?: "default" | "positive" | "danger";
};

/** Mercury/Ramp-style executive KPI grid: 4 spacious elevated panels.
    Value font scales with the card width via container query (same sizing
    as SoftKpiGrid KpiCard, 9cqw — 10cqw is ~1px from overflowing at
    1280px once the fixed ml-1 + companion span are counted; see the
    comment there. `whitespace-nowrap` keeps ₫ attached). */
export function KpiGrid({ items }: { items: KpiPanelItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((it) => (
        <div
          key={it.label}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] [container-type:inline-size]"
        >
          <div className="text-[13.5px] text-[var(--ink-muted)]">{it.label}</div>
          <div className="mt-2 whitespace-nowrap text-[min(32px,9cqw)] font-semibold leading-[1.1] tracking-[-0.03em] tabular-nums text-[var(--ink-primary)]">
            {it.value}
          </div>
          {it.sub && (
            <div
              className={`mt-2 text-[13px] leading-snug ${
                it.tone === "positive"
                  ? "text-[var(--semantic-positive)]"
                  : it.tone === "danger"
                    ? "text-[var(--semantic-danger)]"
                    : "text-[var(--ink-muted)]"
              }`}
            >
              {it.sub}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- 4. StatusDot ---------- */
export type StatusTone = "positive" | "warning" | "danger" | "neutral";

const DOT_CLASS: Record<StatusTone, string> = {
  positive: "bg-[var(--dot-positive)]",
  warning: "bg-[var(--dot-warning)]",
  danger: "bg-[var(--dot-danger)]",
  neutral: "bg-[var(--dot-neutral)]",
};

export function StatusDot({ tone }: { tone: StatusTone }) {
  return <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`} />;
}

/* ---------- 5. DataTable ---------- */
export function DataTable({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto ${className || ""}`}>
      <table className="w-full border-collapse text-[15px] leading-[1.4] text-[var(--ink-primary)]">
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead>{children}</thead>;
}

export function TR({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <tr
      onClick={onClick}
      className={`group border-b border-[var(--border-subtle)] ${onClick ? "cursor-pointer" : ""} hover:bg-[var(--bg-subtle)] ${TRANSITION_FAST} ${className || ""}`}
    >
      {children}
    </tr>
  );
}

export type SortDirection = "asc" | "desc";

export function TH({
  children,
  align,
  sortable,
  sorted,
  onSort,
}: {
  children: ReactNode;
  align?: "left" | "right";
  sortable?: boolean;
  sorted?: SortDirection;
  onSort?: () => void;
}) {
  const alignClass = align === "right" ? "text-right" : "text-left";
  const content = (
    <>
      <span className="truncate">{children}</span>
      {sortable && (
        <span
          aria-hidden="true"
          className={`inline-flex shrink-0 flex-col leading-none ${
            sorted ? "text-[var(--ink-secondary)]" : "opacity-40"
          }`}
        >
          {sorted === "desc" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
              <path d="M6 9l6 6 6-6" />
            </svg>
          ) : sorted === "asc" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
              <path d="M18 15l-6-6-6 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3">
              <path d="M8 9l4-4 4 4" />
              <path d="M8 15l4 4 4-4" />
            </svg>
          )}
        </span>
      )}
    </>
  );
  return (
    <th
      scope="col"
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
      className={`whitespace-nowrap px-6 py-3 text-[12.5px] font-medium tabular-nums text-[var(--ink-muted)] first:pl-6 last:pr-6 ${alignClass}`}
    >
      {sortable ? (
        <button
          type="button"
          onClick={onSort}
          className={`inline-flex items-center gap-1 ${align === "right" ? "flex-row-reverse" : ""} ${TRANSITION_FAST} ${FOCUS_RING} rounded`}
        >
          {content}
        </button>
      ) : (
        <span className="inline-flex items-center gap-1">{content}</span>
      )}
    </th>
  );
}

export function TD({
  children,
  align,
  className,
}: {
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <td
      className={`px-6 py-4 align-top first:pl-6 last:pr-6 ${
        align === "right" ? "whitespace-nowrap text-right tabular-nums" : ""
      } ${className || ""}`}
    >
      {children}
    </td>
  );
}

/* ---------- 6. TableSkeleton ---------- */
export function TableSkeleton({
  columns,
  rows = 6,
}: {
  columns: { width: string }[];
  rows?: number;
}) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="flex items-center gap-3 border-b border-[var(--border-subtle)] py-3"
        >
          {columns.map((c, i) => (
            <div key={i} className={`skeleton h-4 ${c.width}`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- 7. SlideOverDrawer ---------- */
export function SlideOverDrawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), 220);
    return () => window.clearTimeout(t);
  }, [open ]);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mounted, onClose]);

  const close = useCallback(() => onClose(), [onClose]);

  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div
        aria-hidden="true"
        onClick={close}
        className={`absolute inset-0 bg-black/30 transition-opacity duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        className={`absolute right-0 top-0 flex h-full w-[460px] max-w-[92vw] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          visible ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">{title}</h2>
          <button
            type="button"
            onClick={close}
            aria-label="Đóng"
            className={`flex h-8 w-8 items-center justify-center rounded-md text-lg leading-none text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="border-t border-[var(--border-subtle)] px-5 py-4">{footer}</div>
        )}
      </aside>
    </div>
  );
}

/* ---------- 8. SlidingTabs ---------- */
export type SlidingTab = { id: string; label: string; count?: number };

export function SlidingTabs({
  tabs,
  activeId,
  onChange,
}: {
  tabs: SlidingTab[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeIndex = tabs.findIndex((t) => t.id === activeId);
    const el = activeIndex >= 0 ? tabRefs.current[activeIndex] : null;
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setIndicator({ left: rect.left - containerRect.left, width: rect.width });
  }, [tabs, activeId]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className="relative flex gap-1 border-b border-[var(--border-subtle)]"
    >
      {tabs.map((t, i) => {
        const active = t.id === activeId;
        return (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`whitespace-nowrap px-1 py-2 text-[14px] ${TRANSITION_FAST} ${FOCUS_RING} rounded-t ${
              active
                ? "font-medium text-[var(--ink-primary)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className="ml-1.5 tabular-nums text-[var(--ink-muted)]">{t.count}</span>
            )}
          </button>
        );
      })}
      <span
        aria-hidden="true"
        className="absolute bottom-[-1px] h-[2px] bg-[var(--ink-primary)] transition-[left,width] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ left: indicator.left, width: indicator.width }}
      />
    </div>
  );
}

/* ---------- 9. PageHeader ---------- */
export function PageHeader({
  title,
  info,
  actions,
}: {
  title: string;
  info?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="truncate text-[28px] font-semibold leading-[1.2] tracking-[-0.025em] text-[var(--ink-primary)]">
          {title}
        </h1>
        {info}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- 10. InfoTip ---------- */
export function InfoTip({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open ]);

  return (
    <span
      ref={ref}
      className="relative inline-flex align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="Thêm thông tin"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--border-default)] text-[11px] leading-none text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] ${TRANSITION_FAST} ${FOCUS_RING}`}
      >
        ?
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute left-1/2 top-[calc(100%+6px)] z-30 w-max max-w-xs -translate-x-1/2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5 text-[12.5px] leading-snug text-[var(--ink-secondary)] shadow-[0_8px_24px_rgba(24,20,16,0.12)] ${TRANSITION_PANEL}`}
        >
          {children}
        </span>
      )}
    </span>
  );
}
