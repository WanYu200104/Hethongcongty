"use client";

import { useEffect, useRef, useState } from "react";

export type FilterOption = { value: string; label: string };

/* Glass filter pill — h-10 rounded-full popover trigger showing
   "Label: SelectedValue ▾". Keyboard-navigable options (↑/↓/Enter/Esc),
   clearable. value === null means "all". Pass allowClear={false} to use it
   as a plain value selector (no "Tất cả" row, no ×) — e.g. a status
   picker where null is not a valid choice. */
export default function GlassFilterPill({
  label,
  value,
  options,
  onChange,
  allowClear = true,
}: {
  label: string;
  value: string | null;
  options: FilterOption[];
  onChange: (v: string | null) => void;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? null;
  // Row 0 = "Tất cả" (clear) when allowClear, rows offset..n = options.
  const offset = allowClear ? 1 : 0;
  const rowCount = options.length + offset;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const initial = selected ? options.findIndex((o) => o.value === selected.value) + offset : 0;
    setHighlight(initial);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-row="${initial}"]`)
      ?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  const pick = (v: string | null) => {
    onChange(v);
    setOpen(false);
  };

  const pickRow = (row: number) => {
    if (allowClear) pick(row === 0 ? null : options[row - 1].value);
    else pick(options[row].value);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => {
        const next = (h + 1) % rowCount;
        listRef.current?.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
        return next;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => {
        const next = (h - 1 + rowCount) % rowCount;
        listRef.current?.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
        return next;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      pickRow(highlight);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const rowClass = (i: number) =>
    `flex w-full items-center justify-between gap-2 rounded-full px-3.5 py-2 text-left text-[13.5px] transition-colors duration-150 ease-[var(--ease-snap)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
      highlight === i
        ? "bg-[var(--surface-hover)] text-[var(--ink-primary)]"
        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
    }`;

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="glass-bubble flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
      >
        <span className="text-[var(--ink-muted)]">{label}:</span>
        <span className="font-semibold text-[var(--ink-primary)]">
          {selected ? selected.label : "Tất cả"}
        </span>
        <span aria-hidden="true" className={`text-[11px] transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
        {allowClear && selected && (
          <span
            role="button"
            tabIndex={0}
            aria-label={`Xóa bộ lọc ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              pick(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                pick(null);
              }
            }}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-track)] text-[12px] leading-none text-[var(--ink-secondary)] hover:bg-[var(--surface-active)] hover:text-[var(--ink-primary)]"
          >
            ×
          </span>
        )}
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="glass-bubble-elevated absolute left-0 top-[calc(100%+8px)] z-50 min-w-[200px] rounded-[20px] p-1.5"
        >
          {allowClear && (
            <button
              type="button"
              role="option"
              aria-selected={value === null}
              data-row={0}
              tabIndex={-1}
              onMouseEnter={() => setHighlight(0)}
              onClick={() => pick(null)}
              className={rowClass(0)}
            >
              <span>Tất cả</span>
              {value === null && <span aria-hidden="true">✓</span>}
            </button>
          )}
          {options.map((o, i) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              data-row={i + offset}
              tabIndex={-1}
              onMouseEnter={() => setHighlight(i + offset)}
              onClick={() => pick(o.value)}
              className={rowClass(i + offset)}
            >
              <span>{o.label}</span>
              {o.value === value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
