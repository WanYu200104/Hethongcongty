"use client";

import { useRef, useState } from "react";

/* Glass search bubble — h-10 rounded-full, w-260px expanding to 320px on
   focus, "/" kbd micro-pill, clear × button when non-empty. */
export default function GlassSearchBubble({
  value,
  onChange,
  placeholder = "Tìm kiếm…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`glass-bubble flex h-10 items-center gap-2 rounded-full pl-3.5 pr-1.5 transition-[width] duration-[340ms] ease-[var(--ease-spring)] ${
        focused ? "w-[320px]" : "w-[260px]"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            onChange("");
            inputRef.current?.blur();
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
      />
      {value ? (
        <button
          type="button"
          aria-label="Xóa tìm kiếm"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-track)] text-[13px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-active)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          ×
        </button>
      ) : (
        <kbd className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-1.5 font-sans text-[11px] font-medium text-[var(--ink-muted)]">
          /
        </kbd>
      )}
    </div>
  );
}
