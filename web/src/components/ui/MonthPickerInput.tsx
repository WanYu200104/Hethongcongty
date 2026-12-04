"use client";

import { useEffect, useRef, useState } from "react";

/* Custom Vietnamese month picker — NEVER a native <input type="month">.
   Value is a yyyy-mm string or "" for empty. The trigger always shows
   "Tháng m/yyyy"; the popover is a year header + 3×4 grid of months
   (T1..T12). Selecting a month commits and closes; the × clears back
   to "". Keyboard: Arrow keys move the focused month (±1 / ±3),
   Enter commits it, Escape closes.
   Design tokens: --bg-input / --bg-surface-elevated / --border-default /
   --border-strong / --ink-primary / --ink-secondary / --ink-muted /
   --accent-soft-ink / --accent-ink / --accent-ring / --shadow-panel /
   --hairline. */

const MONTHS = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"];

export type YearMonth = { y: number; m: number }; // m: 1-12

export function parseYearMonth(v: string): YearMonth | null {
  const m = /^(\d{4})-(\d{2})$/.exec(v);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  return { y, m: mo };
}

export function toYearMonth({ y, m }: YearMonth): string {
  return `${y}-${String(m).padStart(2, "0")}`;
}

function shiftYM(v: YearMonth, delta: number): YearMonth {
  const d = new Date(v.y, v.m - 1 + delta, 1);
  return { y: d.getFullYear(), m: d.getMonth() + 1 };
}

export default function MonthPickerInput({
  value,
  onChange,
  placeholder = "Chọn tháng",
  disabled = false,
  ariaLabel = "Chọn tháng",
  className = "",
  id,
}: {
  /** yyyy-mm or "" for empty. */
  value: string;
  onChange: (yyyyMm: string) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [focusYM, setFocusYM] = useState<YearMonth | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const today = new Date();
  const currentYM: YearMonth = { y: today.getFullYear(), m: today.getMonth() + 1 };
  const parsed = parseYearMonth(value);
  const [viewYear, setViewYear] = useState(parsed?.y ?? today.getFullYear());

  // Đưa focus bàn phím tới ô tháng đang focus (khi di chuyển bằng phím mũi tên).
  useEffect(() => {
    if (!open || !focusYM) return;
    ref.current
      ?.querySelector<HTMLButtonElement>(`[data-ym="${focusYM.y}-${focusYM.m}"]`)
      ?.focus();
  }, [open, focusYM, viewYear]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      const delta =
        e.key === "ArrowLeft"
          ? -1
          : e.key === "ArrowRight"
            ? 1
            : e.key === "ArrowUp"
              ? -3
              : e.key === "ArrowDown"
                ? 3
                : 0;
      if (delta !== 0) {
        e.preventDefault();
        const base = focusYM ?? parsed ?? currentYM;
        const next = shiftYM(base, delta);
        setViewYear(next.y);
        setFocusYM(next);
        return;
      }
      if (e.key === "Enter" && focusYM) {
        e.preventDefault();
        onChange(toYearMonth(focusYM));
        setOpen(false);
      }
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
  }, [open, focusYM, parsed, currentYM, onChange]);

  const display = parsed ? `Tháng ${parsed.m}/${parsed.y}` : "";
  const ring =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]";

  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          const p = parseYearMonth(value);
          setViewYear(p?.y ?? today.getFullYear());
          setFocusYM(p ?? currentYM);
          setOpen((v) => !v);
        }}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-[14px] bg-[var(--bg-input)] px-3.5 text-[14px] text-[var(--ink-primary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] ${ring} disabled:opacity-50`}
      >
        <span className={`tnum truncate ${display ? "font-medium" : "text-[var(--ink-muted)]"}`}>
          {display || placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Xóa tháng"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-surface-hover)] text-[12px] leading-none text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-active)] hover:text-[var(--ink-primary)]"
            >
              ×
            </span>
          )}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
        </span>
      </button>

      {open && !disabled && (
        <div
          role="dialog"
          aria-label="Chọn tháng"
          style={{ boxShadow: "var(--shadow-panel, 0 8px 24px rgba(31,24,18,0.12))" }}
          className="absolute left-0 top-[calc(100%+8px)] z-50 w-[264px] rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface-elevated)] p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setViewYear((y) => y - 1)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              ‹
            </button>
            <span className="tnum text-[13.5px] font-semibold text-[var(--ink-primary)]">
              Năm {viewYear}
            </span>
            <button
              type="button"
              aria-label="Năm sau"
              onClick={() => setViewYear((y) => y + 1)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              ›
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((label, i) => {
              const m = i + 1;
              const ym: YearMonth = { y: viewYear, m };
              const selected = parsed?.y === viewYear && parsed?.m === m;
              const isCurrent = viewYear === currentYM.y && m === currentYM.m;
              const isFocused = focusYM?.y === viewYear && focusYM?.m === m;
              return (
                <button
                  key={label}
                  type="button"
                  data-ym={`${viewYear}-${m}`}
                  aria-label={`Tháng ${m}, ${viewYear}`}
                  aria-pressed={selected}
                  onFocus={() => setFocusYM(ym)}
                  onClick={() => {
                    onChange(toYearMonth(ym));
                    setOpen(false);
                  }}
                  className={`tnum flex h-9 items-center justify-center rounded-full text-[13.5px] transition-colors duration-150 ease-[var(--ease-snap)] ${ring} ${
                    selected
                      ? "bg-[var(--accent-soft-ink)] font-semibold text-[var(--accent-ink)]"
                      : isCurrent
                        ? "border border-[var(--border-strong)] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface-hover)]"
                        : "font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)]"
                  } ${isFocused && !selected ? "ring-2 ring-[var(--accent-ring)]" : ""}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-[var(--hairline)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(toYearMonth(currentYM));
                setOpen(false);
              }}
              className={`rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              Tháng này
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
              >
                Xóa tháng
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
