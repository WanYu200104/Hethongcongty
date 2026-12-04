"use client";

import { useEffect, useRef, useState } from "react";

/* Custom Vietnamese date picker — NEVER a native <input type="date">.
   Value is an ISO date string (yyyy-mm-dd) or "" for empty. The trigger
   always shows dd/mm/yyyy; the popover is a small month calendar with
   Vietnamese weekday headers (T2..CN). Selecting a day commits and closes;
   the × clears back to "". Keyboard: Arrow keys move the focused day
   (±1 day / ±7 days), Enter commits it, Escape closes.
   Design tokens: --bg-input / --bg-surface / --bg-surface-elevated /
   --border-default / --ink-primary / --ink-secondary / --ink-muted /
   --accent-soft-ink / --accent-ink / --accent-ring / --shadow-panel
   (Phase 4: old-token fallbacks removed — all usages now use new tokens). */

const WD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function isoToDisplay(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function isoToParts(iso: string): { y: number; m: number; d: number } | null {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return { y, m, d };
}

function toISO(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

function shiftISO(iso: string, deltaDays: number): string {
  const p = isoToParts(iso);
  if (!p) return iso;
  const d = new Date(p.y, p.m - 1, p.d + deltaDays);
  return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export default function VietnameseDatePicker({
  value,
  onChange,
  placeholder = "Chọn ngày",
  disabled = false,
  ariaLabel = "Chọn ngày",
  className = "",
}: {
  value: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [focusISO, setFocusISO] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const today = new Date();
  const todayISO = toISO(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const parts = isoToParts(value);
  const [view, setView] = useState({
    y: parts?.y ?? today.getFullYear(),
    m: parts?.m ?? today.getMonth() + 1,
  });

  // Đưa focus bàn phím tới ô ngày đang focus (khi di chuyển bằng phím mũi tên).
  useEffect(() => {
    if (!open || !focusISO) return;
    ref.current?.querySelector<HTMLButtonElement>(`[data-iso="${focusISO}"]`)?.focus();
  }, [open, focusISO, view]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      const delta =
        e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" ? -7 : e.key === "ArrowDown" ? 7 : 0;
      if (delta !== 0) {
        e.preventDefault();
        const base = focusISO ?? value ?? todayISO;
        const next = shiftISO(base, delta);
        const p = isoToParts(next);
        if (p) setView({ y: p.y, m: p.m });
        setFocusISO(next);
        return;
      }
      if (e.key === "Enter" && focusISO) {
        e.preventDefault();
        onChange(focusISO);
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
  }, [open, focusISO, value, todayISO, onChange]);

  const shiftView = (delta: number) => {
    setView((v) => {
      const d = new Date(v.y, v.m - 1 + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() + 1 };
    });
  };

  // Calendar grid: 6 rows x 7 cols, Monday-first. Cells carry their own
  // year/month so leading/trailing days are clickable too.
  const firstDow = (new Date(view.y, view.m - 1, 1).getDay() + 6) % 7; // 0 = Mon
  const dim = daysInMonth(view.y, view.m);
  const prevDim = daysInMonth(view.y, view.m - 1);
  const cells: { y: number; m: number; d: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const n = i - firstDow + 1;
    if (n < 1) {
      const pm = view.m - 1 < 1 ? 12 : view.m - 1;
      const py = view.m - 1 < 1 ? view.y - 1 : view.y;
      cells.push({ y: py, m: pm, d: prevDim + n, inMonth: false });
    } else if (n > dim) {
      const nm = view.m + 1 > 12 ? 1 : view.m + 1;
      const ny = view.m + 1 > 12 ? view.y + 1 : view.y;
      cells.push({ y: ny, m: nm, d: n - dim, inMonth: false });
    } else {
      cells.push({ y: view.y, m: view.m, d: n, inMonth: true });
    }
  }

  const display = isoToDisplay(value);
  const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring,var(--border-focus))]";

  return (
    <div ref={ref} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          const p = isoToParts(value);
          setView({
            y: p?.y ?? today.getFullYear(),
            m: p?.m ?? today.getMonth() + 1,
          });
          setFocusISO(value || todayISO);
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
              aria-label="Xóa ngày"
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
          aria-label="Chọn ngày"
          style={{ boxShadow: "var(--shadow-panel, 0 8px 24px rgba(31,24,18,0.12))" }}
          className="absolute left-0 top-[calc(100%+8px)] z-50 w-[288px] rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface-elevated,var(--bg-surface))] p-3"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => shiftView(-1)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              ‹
            </button>
            <span className="tnum text-[13.5px] font-semibold text-[var(--ink-primary)]">
              Tháng {view.m}, {view.y}
            </span>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => shiftView(1)}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              ›
            </button>
          </div>
          <div className="mb-1 grid grid-cols-7 gap-0.5">
            {WD.map((w) => (
              <span key={w} className="py-1 text-center text-[11px] font-medium text-[var(--ink-muted)]">
                {w}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((c) => {
              const iso = toISO(c.y, c.m, c.d);
              const selected = iso === value;
              const isToday = iso === todayISO;
              const isFocused = iso === focusISO;
              return (
                <button
                  key={iso}
                  type="button"
                  data-iso={iso}
                  aria-pressed={selected}
                  onFocus={() => setFocusISO(iso)}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`tnum flex h-9 items-center justify-center rounded-full text-[13.5px] transition-colors duration-150 ease-[var(--ease-snap)] ${ring} ${
                    selected
                      ? "bg-[var(--accent-soft-ink)] font-semibold text-[var(--accent-ink)]"
                      : isToday
                        ? "border border-[var(--border-strong)] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface-hover)]"
                        : c.inMonth
                          ? "text-[var(--ink-primary)] hover:bg-[var(--bg-surface-hover)]"
                          : "text-[var(--ink-muted)] hover:bg-[var(--bg-surface-hover)]"
                  } ${isFocused && !selected ? "ring-2 ring-[var(--accent-ring,var(--border-focus))]" : ""}`}
                >
                  {c.d}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-[var(--hairline)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayISO);
                setOpen(false);
              }}
              className={`rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--ink-primary)] ${ring}`}
            >
              Hôm nay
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
                Xóa ngày
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
