"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/Sidebar";

/* ---------- Breadcrumb theo route ---------- */
type Crumb = { group: string; page: string };
const CRUMBS: Record<string, Crumb> = {
  "/classes": { group: "Quản lý lớp học", page: "Danh sách lớp học" },
  "/tuition": { group: "Quản lý lớp học", page: "Thống kê học phí" },
  "/attendance": { group: "Quản lý lớp học", page: "Điểm danh học sinh" },
  "/acceptance": { group: "Quản lý lớp học", page: "Nghiệm thu phòng" },
  "/staff": { group: "Quản lý nhân sự", page: "Nhân sự bộ phận" },
  "/staff-attendance": { group: "Quản lý nhân sự", page: "Quản lý chấm công" },
  "/report": { group: "Báo cáo & Đối soát", page: "Báo cáo" },
  "/settlement": { group: "Báo cáo & Đối soát", page: "Đối soát lớp liên kết" },
  "/settings": { group: "Nghiên cứu & Hệ thống", page: "Cài đặt chung" },
  "/accounts": { group: "Nghiên cứu & Hệ thống", page: "Quản lý tài khoản" },
  "/students": { group: "Quản lý lớp học", page: "Học sinh" },
  "/under-construction": { group: "Nghiên cứu & Hệ thống", page: "Đang xây dựng" },
};

function crumbsFor(pathname: string): Crumb {
  if (CRUMBS[pathname]) return CRUMBS[pathname];
  if (pathname.startsWith("/classes/")) return { group: "Quản lý lớp học", page: "Chi tiết lớp" };
  if (pathname.startsWith("/students/")) return { group: "Quản lý lớp học", page: "Hồ sơ học sinh" };
  if (pathname.startsWith("/staff/")) return { group: "Quản lý nhân sự", page: "Chi tiết nhân sự" };
  return { group: "Hệ thống đào tạo", page: "Trang chính" };
}

const NAV_PAGES: { label: string; href: string; group: string }[] = [
  { label: "Danh sách lớp học", href: "/classes", group: "Quản lý lớp học" },
  { label: "Thống kê học phí", href: "/tuition", group: "Quản lý lớp học" },
  { label: "Điểm danh học sinh", href: "/attendance", group: "Quản lý lớp học" },
  { label: "Nghiệm thu phòng", href: "/acceptance", group: "Quản lý lớp học" },
  { label: "Nhân sự bộ phận", href: "/staff", group: "Quản lý nhân sự" },
  { label: "Quản lý chấm công", href: "/staff-attendance", group: "Quản lý nhân sự" },
  { label: "Báo cáo", href: "/report", group: "Báo cáo & Đối soát" },
  { label: "Đối soát lớp liên kết", href: "/settlement", group: "Báo cáo & Đối soát" },
  { label: "Cài đặt chung", href: "/settings", group: "Nghiên cứu & Hệ thống" },
  { label: "Quản lý tài khoản", href: "/accounts", group: "Nghiên cứu & Hệ thống" },
];

type ClassHit = { id: number; name: string; subject: string; teachers: string };
type StaffHit = { id: number; name: string; role: string };

/* ---------- Command palette (⌘K): tìm nhanh lớp / nhân sự / trang ---------- */
function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [classes, setClasses] = useState<ClassHit[]>([]);
  const [staff, setStaff] = useState<StaffHit[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setSel(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    if (!loaded) {
      (async () => {
        try {
          const [cRes, sRes] = await Promise.all([
            fetch("/api/classes", { credentials: "include" }),
            fetch("/api/staff", { credentials: "include" }),
          ]);
          const cJson = await cRes.json().catch(() => ({}));
          const sJson = await sRes.json().catch(() => ({}));
          if (cJson.ok && Array.isArray(cJson.data)) {
            setClasses(
              cJson.data.map((c: { id: number; name: string; subject: string; teachers?: { staffName?: string }[] }) => ({
                id: c.id,
                name: c.name,
                subject: c.subject,
                teachers: (c.teachers || []).map((t) => t.staffName || "").filter(Boolean).join(", "),
              })),
            );
          }
          if (sJson.ok && Array.isArray(sJson.data)) {
            setStaff(
              sJson.data.map((s: { id: number; name: string; role: string }) => ({
                id: s.id,
                name: s.name,
                role: s.role,
              })),
            );
          }
        } catch {
          /* tìm kiếm trang vẫn hoạt động khi API lỗi */
        } finally {
          setLoaded(true);
        }
      })();
    }
    return () => window.clearTimeout(t);
  }, [open, loaded]);

  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const needle = norm(q.trim());

  const pageHits = NAV_PAGES.filter((p) => !needle || norm(p.label).includes(needle) || norm(p.group).includes(needle));
  const classHits = needle
    ? classes.filter((c) => norm(`${c.name} ${c.subject} ${c.teachers}`).includes(needle)).slice(0, 6)
    : classes.slice(0, 6);
  const staffHits = needle
    ? staff.filter((s) => norm(`${s.name} ${s.role}`).includes(needle)).slice(0, 4)
    : [];

  const results: { kind: "page" | "class" | "staff"; label: string; sub: string; href: string }[] = [
    ...pageHits.map((p) => ({ kind: "page" as const, label: p.label, sub: p.group, href: p.href })),
    ...classHits.map((c) => ({ kind: "class" as const, label: c.name, sub: `${c.subject}${c.teachers ? ` · ${c.teachers}` : ""}`, href: `/classes/${c.id}` })),
    ...staffHits.map((s) => ({ kind: "staff" as const, label: s.name, sub: s.role, href: `/staff/${s.id}` })),
  ].slice(0, 10);

  const go = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSel((s) => Math.min(results.length - 1, s + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSel((s) => Math.max(0, s - 1));
      } else if (e.key === "Enter" && results[sel]) {
        go(results[sel].href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, results, sel, go]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[16vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[0_16px_48px_rgba(31,24,18,0.2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="h-[18px] w-[18px] shrink-0 text-[var(--text-tertiary)]" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            placeholder="Tìm lớp, nhân sự, trang…"
            className="h-12 w-full bg-transparent text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]"
          />
          <kbd className="shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-surface-hover)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-tertiary)]">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13.5px] text-[var(--text-tertiary)]">
              Không tìm thấy kết quả cho “{q}”.
            </p>
          ) : (
            results.map((r, i) => (
              <button
                key={r.kind + r.href}
                type="button"
                onMouseEnter={() => setSel(i)}
                onClick={() => go(r.href)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-150 ease-out ${
                  i === sel ? "bg-[var(--bg-surface-hover)]" : ""
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-text)]">
                  {r.kind === "class" ? "Lớp" : r.kind === "staff" ? "NS" : "»"}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                    {r.label}
                  </span>
                  <span className="block truncate text-[12px] text-[var(--text-tertiary)]">{r.sub}</span>
                </span>
                {i === sel && (
                  <kbd className="shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-surface-hover)] px-1.5 py-0.5 text-[11px] text-[var(--text-tertiary)]">
                    ↵
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
        <div className="border-t border-[var(--border-subtle)] bg-[var(--footer-bg)] px-4 py-2 text-[12px] text-[var(--text-tertiary)]">
          ↑↓ để di chuyển · Enter để mở · Esc để đóng
        </div>
      </div>
    </div>
  );
}

export default function AppHeader() {
  const pathname = usePathname();
  const crumb = crumbsFor(pathname);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!bellOpen) return;
    const onDown = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [bellOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#fbf9f5]/85 px-4 backdrop-blur-md dark:bg-[#1c140d]/85 md:px-6">
        {/* Breadcrumb — thay tên công ty lặp lại */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
          <span className="truncate whitespace-nowrap text-[var(--text-tertiary)]">{crumb.group}</span>
          <span className="shrink-0 text-[var(--text-tertiary)]" aria-hidden="true">
            /
          </span>
          <span className="truncate whitespace-nowrap font-medium text-[var(--text-primary)]">
            {crumb.page}
          </span>
        </nav>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-8 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-tertiary)] transition-colors duration-150 ease-out hover:border-[var(--border-focus)] hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 sm:flex"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
            <span>Tìm nhanh…</span>
            <kbd className="rounded border border-[var(--border-default)] bg-[var(--bg-surface-hover)] px-1 py-px text-[10.5px] font-medium leading-none text-[var(--text-tertiary)]">
              ⌘K
            </kbd>
          </button>
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((v) => !v)}
              aria-label="Thông báo"
              aria-expanded={bellOpen}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
                <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0" />
              </svg>
            </button>
            {bellOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-72 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[0_8px_24px_rgba(31,24,18,0.12)]">
                <p className="text-[13.5px] font-medium text-[var(--text-primary)]">Thông báo</p>
                <p className="mt-1 text-[13px] leading-5 text-[var(--text-tertiary)]">
                  Chưa có thông báo mới.
                </p>
              </div>
            )}
          </div>
          <ThemeToggle />
        </div>
      </header>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
