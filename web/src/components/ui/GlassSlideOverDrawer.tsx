"use client";

import { useEffect, useState, type ReactNode } from "react";

/* Glass slide-over drawer — fixed right-3 top-3 bottom-3, max-w-460px,
   rounded-[24px] glass-bubble, slide-in 320ms spring, backdrop bg-black/15,
   closes on Esc / outside click. */
export default function GlassSlideOverDrawer({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const [render, setRender] = useState(open);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (open) {
      setRender(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
      return () => cancelAnimationFrame(raf);
    }
    setEntered(false);
    const t = setTimeout(() => setRender(false), 320);
    return () => clearTimeout(t);
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!render) return null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/15 transition-opacity duration-300"
        style={{ opacity: entered ? 1 : 0 }}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="glass-bubble-elevated fixed bottom-3 right-3 top-3 z-50 flex w-[min(460px,calc(100vw-24px))] flex-col rounded-[24px] transition-transform duration-[320ms] ease-[var(--ease-spring)]"
        style={{ transform: entered ? "translateX(0)" : "translateX(calc(100% + 12px))" }}
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-5">
          <h2 className="min-w-0 truncate text-[16px] font-semibold text-[var(--ink-primary)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[16px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      </aside>
    </>
  );
}
