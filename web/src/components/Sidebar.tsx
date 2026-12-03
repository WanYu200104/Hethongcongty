"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

/* Icon SVG nét mảnh (stroke 1.5), không dùng emoji làm icon. */
function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || "h-5 w-5 shrink-0"}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS: Record<string, string> = {
  classes: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5v15z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  tuition: "M3 3v18h18 M7 14l4-4 3 3 5-6",
  attendance: "M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  acceptance: "M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-4h6v4 M9 10h.01 M15 10h.01",
  staff: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  staffAttendance: "M8 2v4 M16 2v4 M3 10h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 16l2 2 4-4",
  report: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M9 13h6 M9 17h6",
  settlement: "M12 3v18 M5 7h14 M5 7l-2 5a3.5 3.5 0 0 0 7 0L8 7 M19 7l-2 5a3.5 3.5 0 0 0 7 0l-2-5",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
  accounts: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  flask: "M9 3h6 M10 3v6L4.5 19a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3 M7.5 14h9",
  briefcase: "M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
  chevron: "M6 9l6 6 6-6",
  panelLeftClose: "M3 3h18v18H3z M9 3v18 M16 15l-3-3 3-3",
  panelLeftOpen: "M3 3h18v18H3z M15 3v18 M8 15l3-3-3-3",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4",
  moon: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z",
  chevronUp: "M18 15l-6-6-6 6",
};

type NavItem = { label: string; href: string; perm?: string; icon: string };
type NavGroup = {
  title: string;
  divider?: boolean;
  items: NavItem[];
  accordion?: { title: string; icon: string; items: NavItem[] };
};

/* 4 nhóm điều hướng — giữ nguyên mọi route & phân quyền hiện có. */
const NAV: NavGroup[] = [
  {
    title: "Quản lý lớp học",
    items: [
      { label: "Danh sách lớp học", href: "/classes", perm: "classes", icon: "classes" },
      { label: "Thống kê học phí", href: "/tuition", perm: "tuitionStats", icon: "tuition" },
      { label: "Điểm danh học sinh", href: "/attendance", perm: "attendance", icon: "attendance" },
      { label: "Nghiệm thu phòng", href: "/acceptance", perm: "acceptance", icon: "acceptance" },
    ],
  },
  {
    title: "Quản lý nhân sự",
    items: [
      { label: "Nhân sự bộ phận", href: "/staff", perm: "staff", icon: "staff" },
      { label: "Quản lý chấm công", href: "/staff-attendance", perm: "staffAttendance", icon: "staffAttendance" },
    ],
  },
  {
    title: "Báo cáo & Đối soát",
    items: [
      { label: "Báo cáo", href: "/report", perm: "report", icon: "report" },
      { label: "Đối soát lớp liên kết", href: "/settlement", perm: "settlement", icon: "settlement" },
    ],
  },
  {
    title: "Nghiên cứu & Hệ thống",
    divider: true,
    items: [
      { label: "Nghiên cứu & PT phần mềm", href: "/under-construction", icon: "flask" },
      { label: "Nghiên cứu & Tư vấn chính sách", href: "/under-construction", icon: "briefcase" },
    ],
    accordion: {
      title: "Cài đặt",
      icon: "settings",
      items: [
        { label: "Cài đặt chung", href: "/settings", perm: "settings", icon: "settings" },
        { label: "Quản lý tài khoản", href: "/accounts", perm: "accounts", icon: "accounts" },
      ],
    },
  },
];

function hasPerm(permissions: string[], perm?: string) {
  return !perm || permissions.includes(perm);
}

function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* bỏ qua */
    }
  };
  return { dark, toggle };
}

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      title={dark ? "Giao diện sáng" : "Giao diện tối"}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
    >
      <Icon d={dark ? ICONS.sun : ICONS.moon} className="h-[18px] w-[18px]" />
    </button>
  );
}

function initialsOf(username: string): string {
  const clean = username.trim();
  if (!clean) return "AD";
  return clean.slice(0, 2).toUpperCase();
}

export default function Sidebar({
  permissions,
  username,
}: {
  permissions: string[];
  username: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(
    () => pathname.startsWith("/settings") || pathname.startsWith("/accounts"),
  );
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { dark, toggle: toggleTheme } = useTheme();

  /* < 1280px: tự thu gọn sidebar về icon-only. */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const apply = () => setCollapsed(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [userMenuOpen]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const role =
    username === "admin" || permissions.includes("accounts")
      ? "Quản trị viên"
      : "Nhân viên";

  const logout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      /* vẫn chuyển về trang đăng nhập */
    }
    router.push("/login");
    router.refresh();
  };

  const linkClass = (href: string, active: boolean) =>
    `group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] leading-5 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 ${
      active
        ? "bg-[var(--bg-nav-active)] font-semibold text-[var(--text-primary)]"
        : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
    } ${collapsed ? "justify-center px-0" : ""}`;

  const visibleGroups = NAV.map((g) => {
    const items = g.items.filter((it) => hasPerm(permissions, it.perm));
    const accItems = (g.accordion?.items || []).filter((it) => hasPerm(permissions, it.perm));
    return { ...g, items, accItems };
  }).filter((g) => g.items.length > 0 || g.accItems.length > 0);

  return (
    <aside
      className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-app)] transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
        collapsed ? "w-[68px]" : "w-[252px]"
      }`}
    >
      {/* Header sidebar 56px: monogram Đ + tên hệ thống + nút thu gọn */}
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-[var(--border-subtle)] px-3">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Mở rộng sidebar"
            title="Mở rộng sidebar"
            className="mx-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[15px] font-bold text-white transition-colors duration-150 ease-out hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
          >
            Đ
          </button>
        ) : (
          <>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[15px] font-bold text-white">
              Đ
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-bold text-[var(--text-primary)]">Đắc Thành</p>
              <p className="truncate text-[11.5px] text-[var(--text-tertiary)]">Hệ thống đào tạo</p>
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Thu gọn sidebar"
              title="Thu gọn sidebar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-tertiary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            >
              <Icon d={ICONS.panelLeftClose} className="h-[18px] w-[18px]" />
            </button>
          </>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-3">
        {visibleGroups.map((g, gi) => (
          <div key={g.title} className={gi === 0 ? "" : "mt-5"}>
            {g.divider && (
              <div className="mx-1 mb-4 border-t border-[var(--border-subtle)]" aria-hidden="true" />
            )}
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-[var(--text-tertiary)]">
                {g.title}
              </p>
            )}
            {g.items.map((it) => {
              const active = isActive(it.href);
              return (
                <Link
                  key={it.href + it.label}
                  href={it.href}
                  title={it.label}
                  className={`${linkClass(it.href, active)} mb-0.5`}
                >
                  {active && !collapsed && (
                    <span
                      className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    d={ICONS[it.icon]}
                    className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[var(--accent-text)]" : ""}`}
                  />
                  {!collapsed && <span className="truncate whitespace-nowrap">{it.label}</span>}
                </Link>
              );
            })}
            {g.accordion && g.accItems.length > 0 && (
              <div className="mb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (collapsed) {
                      setCollapsed(false);
                      setSettingsOpen(true);
                    } else {
                      setSettingsOpen((v) => !v);
                    }
                  }}
                  title={g.accordion.title}
                  aria-expanded={settingsOpen}
                  className={`group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] leading-5 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 ${
                    g.accItems.some((it) => isActive(it.href))
                      ? "bg-[var(--bg-nav-active)] font-semibold text-[var(--text-primary)]"
                      : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  } ${collapsed ? "justify-center px-0" : "justify-between"}`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      d={ICONS[g.accordion.icon]}
                      className={`h-[18px] w-[18px] shrink-0 ${g.accItems.some((it) => isActive(it.href)) ? "text-[var(--accent-text)]" : ""}`}
                    />
                    {!collapsed && <span className="truncate whitespace-nowrap">{g.accordion.title}</span>}
                  </span>
                  {!collapsed && (
                    <Icon
                      d={ICONS.chevron}
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${settingsOpen ? "rotate-180" : ""}`}
                    />
                  )}
                </button>
                {!collapsed && (
                  <div className="accordion-grid" data-open={settingsOpen}>
                    <div>
                      <div className="ml-2.5 mt-0.5 space-y-0.5 border-l border-[var(--border-subtle)] pl-2.5">
                        {g.accItems.map((it) => {
                          const active = isActive(it.href);
                          return (
                            <Link
                              key={it.href}
                              href={it.href}
                              title={it.label}
                              className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] leading-5 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 ${
                                active
                                  ? "bg-[var(--bg-nav-active)] font-semibold text-[var(--text-primary)]"
                                  : "font-normal text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              {active && (
                                <span
                                  className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate whitespace-nowrap">{it.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </nav>

      {/* Footer: user profile trigger + popover (đăng xuất nằm ở đây, không ở header) */}
      <div ref={userMenuRef} className="relative shrink-0 border-t border-[var(--border-subtle)] p-2">
        {userMenuOpen && (
          <div
            className={`absolute bottom-[calc(100%+8px)] z-50 w-60 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-[0_8px_24px_rgba(31,24,18,0.12)] ${
              collapsed ? "left-[calc(100%+8px)]" : "left-2 right-2 w-auto"
            }`}
          >
            <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent-text)]">
                {initialsOf(username)}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                  {username}
                </span>
                <span className="block truncate text-[12px] text-[var(--text-tertiary)]">{role}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            >
              <span className="flex items-center gap-2.5">
                <Icon d={dark ? ICONS.sun : ICONS.moon} className="h-[18px] w-[18px] shrink-0" />
                {dark ? "Giao diện sáng" : "Giao diện tối"}
              </span>
              <span
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 ${dark ? "bg-[var(--accent)]" : "bg-[var(--border-default)]"}`}
                aria-hidden="true"
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-150 ${dark ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
            </button>
            <Link
              href="/accounts"
              onClick={() => setUserMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            >
              <Icon d={ICONS.accounts} className="h-[18px] w-[18px] shrink-0" />
              Cài đặt tài khoản
            </Link>
            <div className="my-1 border-t border-[var(--border-subtle)]" aria-hidden="true" />
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium text-[var(--danger)] transition-colors duration-150 ease-out hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 dark:hover:bg-red-950/40"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9" />
              </svg>
              {loggingOut ? "Đang đăng xuất…" : "Đăng xuất"}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setUserMenuOpen((v) => !v)}
          aria-expanded={userMenuOpen}
          aria-label="Tài khoản của tôi"
          title={username}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 ${
            collapsed ? "justify-center px-0" : ""
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent-text)]">
            {initialsOf(username)}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                  {username}
                </span>
                <span className="block truncate text-[12px] text-[var(--text-tertiary)]">{role}</span>
              </span>
              <Icon
                d={ICONS.chevronUp}
                className={`h-4 w-4 shrink-0 text-[var(--text-tertiary)] transition-transform duration-150 ${userMenuOpen ? "rotate-180" : ""}`}
              />
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
