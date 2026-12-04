"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/* ---------- API helper: mọi response theo contract { ok, data } / { ok:false, error } ---------- */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) {
    throw new Error(
      typeof json.error === "string" && json.error ? json.error : `Lỗi ${res.status}`,
    );
  }
  return json.data as T;
}

/* ---------- Toast: dùng toast("...") ở bất cứ đâu; ToastHost đặt trong (app)/layout ---------- */
type ToastItem = { id: number; message: string; type: "success" | "error" | "info" };
let toastId = 0;

export function toast(message: string, type: "success" | "error" | "info" = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("app-toast", { detail: { id: ++toastId, message, type } }),
  );
}

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const handler = (e: Event) => {
      const t = (e as CustomEvent<ToastItem>).detail;
      setItems((prev) => [...prev, t]);
      window.setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), 4000);
    };
    window.addEventListener("app-toast", handler);
    return () => window.removeEventListener("app-toast", handler);
  }, []);
  if (items.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex w-80 flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className="rounded-lg bg-[var(--ink-primary)] px-4 py-3 text-sm text-white shadow-lg dark:bg-white dark:text-[#181410]"
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}

/* ---------- Spinner: ring only, no text (label prop kept for compat, ignored) ---------- */
export function Spinner({ label }: { label?: string }) {
  void label;
  return (
    <div className="flex items-center justify-center py-8">
      <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-default)] border-t-[var(--accent-soft-ink)]" />
    </div>
  );
}

/* ---------- EmptyState: calm single-line message, no border card, no icon ---------- */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <p className="text-[13.5px] text-[var(--ink-muted)]">{title}</p>
      {hint && <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className={`card max-h-[90vh] w-full overflow-y-auto p-5 ${wide ? "max-w-3xl" : "max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg px-2 py-1 text-lg leading-none text-[var(--ink-muted)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--ink-primary)]"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- ConfirmDialog ---------- */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmText = "Xóa",
  onConfirm,
  onCancel,
  busy,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-[var(--ink-secondary)]">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
          Hủy
        </button>
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg bg-[var(--semantic-danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? "Đang xử lý..." : confirmText}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const pages: number[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
  }
  return (
    <div className="mt-4 flex items-center justify-center gap-1">
      <button
        type="button"
        className="btn-ghost px-3 py-1 text-sm"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Trước
      </button>
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && pages[i - 1] !== p - 1 && <span className="px-1 text-[var(--ink-muted)]">…</span>}
          <button
            type="button"
            onClick={() => onChange(p)}
            className={`rounded-lg px-3 py-1 text-sm ${
              p === page
                ? "bg-[var(--accent-soft-ink)] font-medium text-[var(--accent-ink)]"
                : "border border-[var(--border-default)] hover:bg-[var(--bg-panel-hover)]"
            }`}
          >
            {p}
          </button>
        </span>
      ))}
      <button
        type="button"
        className="btn-ghost px-3 py-1 text-sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Sau
      </button>
    </div>
  );
}

/* ---------- Định dạng tiền ---------- */
export function formatMoney(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("vi-VN").format(n) + "đ";
}

/* ---------- Click-outside helper ---------- */
function useClickOutside(
  ref: React.RefObject<HTMLElement>,
  onOutside: () => void,
  active: boolean,
) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onOutside, active]);
}

/* ---------- Select: custom popover select (không dùng <select> native) ----------
   Design tokens: --bg-input / --bg-surface / --bg-surface-elevated /
   --border-default / --ink-primary / --ink-secondary / --ink-muted /
   --accent-soft-bg / --accent-soft-ink / --accent-ring / --shadow-panel
   (Phase 4: old-token fallbacks removed — all usages now use new tokens). */
export type SelectOption = { value: string | number; label: string };

export function Select({
  value,
  options,
  onChange,
  placeholder = "— Chọn —",
  buttonContent,
  activeDot,
  className,
  ariaLabel,
  disabled = false,
  size = "md",
  buttonClassName,
  dropUp = false,
  popoverClassName,
}: {
  value: string | number;
  options: SelectOption[];
  onChange: (value: string | number) => void;
  placeholder?: string;
  /** Nội dung nút tùy chỉnh (vd: "Môn học ▾" cho bộ lọc); mặc định hiện label đã chọn. */
  buttonContent?: ReactNode;
  /** Chấm tròn báo bộ lọc đang bật. */
  activeDot?: boolean;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** "md": nút cao như .input; "sm": gọn cho ô bảng (chấm công). */
  size?: "md" | "sm";
  /** Ghi đè toàn bộ class của nút (dùng cho tone màu theo trạng thái, vd: ô chấm công). */
  buttonClassName?: string;
  /** Mở popover hướng lên trên (dùng cho các dòng cuối bảng để không bị cắt). */
  dropUp?: boolean;
  /** Class thêm cho popover (vd: min-w để label dài không bị cắt trong ô hẹp). */
  popoverClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  useClickOutside(ref, () => setOpen(false), open);

  const selected = options.find((o) => String(o.value) === String(value));
  const selectedIndex = options.findIndex((o) => String(o.value) === String(value));

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlight(selectedIndex >= 0 ? selectedIndex : 0);
      } else {
        setHighlight((h) => {
          const next = e.key === "ArrowDown" ? h + 1 : h - 1;
          return Math.max(0, Math.min(options.length - 1, next));
        });
      }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open && highlight >= 0 && options[highlight]) {
        onChange(options[highlight].value);
        setOpen(false);
      } else {
        setOpen(true);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const defaultButtonClass =
    size === "sm"
      ? "inline-flex h-7 w-full items-center justify-between gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-input)] px-1.5 py-1 text-[11px] text-[var(--ink-primary)] transition-colors duration-150 ease-out hover:border-[var(--accent-ring,var(--border-focus))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring,var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-50"
      : "inline-flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-input)] px-3 text-[14px] text-[var(--ink-primary)] transition-colors duration-150 ease-out hover:border-[var(--accent-ring,var(--border-focus))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring,var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div ref={ref} className={`relative ${className || ""}`}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-disabled={disabled}
        aria-activedescendant={open && highlight >= 0 ? `${listboxId}-opt-${highlight}` : undefined}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setHighlight(selectedIndex >= 0 ? selectedIndex : 0);
        }}
        onKeyDown={onKeyDown}
        className={buttonClassName ?? defaultButtonClass}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {activeDot && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-soft-ink)]" aria-hidden="true" />
          )}
          <span className="truncate">
            {buttonContent ?? (selected ? selected.label : <span className="text-[var(--ink-muted)]">{placeholder}</span>)}
          </span>
        </span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`${size === "sm" ? "h-3 w-3" : "h-4 w-4"} shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && !disabled && (
        <div
          role="listbox"
          id={listboxId}
          style={{ boxShadow: "var(--shadow-panel, 0 8px 24px rgba(31,24,18,0.12))" }}
          className={`absolute left-0 right-0 z-30 max-h-64 overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-elevated,var(--bg-surface))] p-1 ${
            dropUp ? "bottom-[calc(100%+4px)]" : "top-[calc(100%+4px)]"
          } ${popoverClassName || ""}`}
        >
          {options.map((o, i) => {
            const isSelected = String(o.value) === String(value);
            return (
              <button
                key={String(o.value)}
                id={`${listboxId}-opt-${i}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                onMouseEnter={() => setHighlight(i)}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13.5px] transition-colors duration-150 ease-out ${
                  isSelected
                    ? "bg-[var(--accent-soft-bg)] font-medium text-[var(--ink-primary)]"
                    : highlight === i
                      ? "bg-[var(--bg-surface-hover)] text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)]"
                }`}
              >
                <span className="truncate">{o.label}</span>
                {isSelected && (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-[var(--accent-soft-ink)]" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Menu: dropdown menu dùng cho nút "…" (thao tác) ---------- */
export type MenuItem = {
  label: string;
  onClick: () => void;
  danger?: boolean;
};

export function Menu({
  children,
  items,
  align = "right",
  ariaLabel,
  buttonClassName,
  dropUp,
}: {
  /** Nội dung nút mở menu (thường là icon "…"). */
  children: ReactNode;
  items: MenuItem[];
  align?: "left" | "right";
  ariaLabel?: string;
  buttonClassName?: string;
  /** Mở menu hướng lên trên (dùng cho các dòng cuối bảng để không bị cắt). */
  dropUp?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false), open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={
          buttonClassName ||
          "flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
        }
      >
        {children}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-30 w-44 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-panel)] ${
            dropUp ? "bottom-[calc(100%+4px)]" : "top-[calc(100%+4px)]"
          } ${align === "right" ? "right-0" : "left-0"}`}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onClick();
              }}
              className={`flex w-full rounded-md px-2.5 py-2 text-left text-[13.5px] transition-colors duration-150 ease-out ${
                it.danger
                  ? "text-[var(--danger)] hover:bg-[var(--status-red-bg)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
