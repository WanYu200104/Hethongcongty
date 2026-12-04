"use client";

import { useLayoutEffect, useRef, useState } from "react";

export type SegmentedItem = { id: string; label: string; count?: number };

/* Glass segmented control — track p-1 rounded-full on surface-track;
   the active pill glides (offsetLeft / offsetWidth measured with
   useLayoutEffect + ResizeObserver, spring 340ms). Text h-8 px-4 13.5px. */
export default function GlassSegmentedControl({
  items,
  value,
  onChange,
}: {
  items: SegmentedItem[];
  value: string;
  onChange: (id: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const measure = () => {
      const idx = items.findIndex((it) => it.id === value);
      const btn = idx >= 0 ? btnRefs.current[idx] : null;
      if (btn && trackRef.current) {
        setPill({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (trackRef.current) ro.observe(trackRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [items, value]);

  return (
    <div
      ref={trackRef}
      role="tablist"
      className="relative inline-flex max-w-full rounded-full bg-[var(--surface-track)] p-1"
    >
      {/* Gliding active pill */}
      <span
        aria-hidden="true"
        className="absolute top-1 bottom-1 rounded-full bg-[var(--surface-sheet)] shadow-[var(--panel-shadow)] transition-[left,width] duration-[340ms] ease-[var(--ease-spring)]"
        style={{
          left: pill.left,
          width: pill.width,
          opacity: pill.ready ? 1 : 0,
        }}
      />
      {items.map((it, i) => {
        const active = it.id === value;
        return (
          <button
            key={it.id}
            ref={(el) => {
              btnRefs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className={`relative z-10 flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13.5px] transition-colors duration-150 ease-[var(--ease-snap)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
              active
                ? "font-semibold text-[var(--ink-primary)]"
                : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <span className="truncate">{it.label}</span>
            {it.count !== undefined && (
              <span
                className={`tnum rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                  active
                    ? "bg-[var(--surface-track)] text-[var(--ink-secondary)]"
                    : "bg-[var(--surface-sheet)] text-[var(--ink-muted)]"
                }`}
              >
                {it.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
