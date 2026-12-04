"use client";

import { useEffect, useRef, useState } from "react";

export type MonthValue = { year: number; month: number }; // month: 1–12

const MONTHS = [
  "Thg 1",
  "Thg 2",
  "Thg 3",
  "Thg 4",
  "Thg 5",
  "Thg 6",
  "Thg 7",
  "Thg 8",
  "Thg 9",
  "Thg 10",
  "Thg 11",
  "Thg 12",
];

function shift(v: MonthValue, delta: number): MonthValue {
  const d = new Date(v.year, v.month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

/* Glass month stepper — h-10 rounded-full glass-bubble pill: ‹ button,
   centre label button ("Tháng 12, 2026") opening a glass popover
   (rounded-[22px] p-3 w-[264px]) with a Year stepper and a 3×4
   Vietnamese month grid (active = glossy espresso pill). */
export default function GlassMonthStepper({
  value,
  onChange,
}: {
  value: MonthValue;
  onChange: (v: MonthValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftYear, setDraftYear] = useState(value.year);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setDraftYear(value.year);
  }, [open, value.year]);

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

  const stepBtn =
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[16px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]";

  return (
    <div ref={rootRef} className="relative inline-block">
      <div className="glass-bubble flex h-10 items-center gap-0.5 rounded-full px-1.5">
        <button
          type="button"
          aria-label="Tháng trước"
          onClick={() => onChange(shift(value, -1))}
          className={stepBtn}
        >
          ‹
        </button>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className="flex h-8 min-w-[132px] items-center justify-center rounded-full px-2 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          Tháng {value.month}, {value.year}
        </button>
        <button
          type="button"
          aria-label="Tháng sau"
          onClick={() => onChange(shift(value, 1))}
          className={stepBtn}
        >
          ›
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Chọn tháng"
          className="glass-bubble-elevated absolute left-0 top-[calc(100%+8px)] z-50 w-[264px] rounded-[22px] p-3"
        >
          {/* Year stepper */}
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setDraftYear((y) => y - 1)}
              className={stepBtn}
            >
              ‹
            </button>
            <span className="tnum text-[14px] font-semibold text-[var(--ink-primary)]">
              Năm {draftYear}
            </span>
            <button
              type="button"
              aria-label="Năm sau"
              onClick={() => setDraftYear((y) => y + 1)}
              className={stepBtn}
            >
              ›
            </button>
          </div>
          {/* 3×4 Vietnamese month grid */}
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((label, i) => {
              const m = i + 1;
              const active = draftYear === value.year && m === value.month;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    onChange({ year: draftYear, month: m });
                    setOpen(false);
                  }}
                  className={`flex h-9 items-center justify-center rounded-full text-[13px] transition-all duration-150 ease-[var(--ease-snap)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
                    active
                      ? "glossy-espresso font-semibold text-white"
                      : "font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
