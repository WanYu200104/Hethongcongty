"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AvatarBadge, AVATAR_CHANGED_EVENT } from "@/components/AvatarPicker";

/* Chỉ giữ các icon thuần chức năng (chevron thu gọn / accordion / popover).
   Điều hướng là text-only — không còn icon cho từng mục. */
function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || "h-4 w-4 shrink-0"}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  chevron: "M6 9l6 6 6-6",
  chevronUp: "M18 15l-6-6-6 6",
  panelLeftClose: "M3 3h18v18H3z M9 3v18 M16 15l-3-3 3-3",
};

/** Event để nút menu trên AppHeader (mobile) mở/đóng drawer sidebar. */
export const SIDEBAR_DRAWER_EVENT = "toggle-sidebar-drawer";

/** Dispatch event mở/đóng drawer sidebar trên mobile. */
export function toggleSidebarDrawer() {
  window.dispatchEvent(new CustomEvent(SIDEBAR_DRAWER_EVENT));
}

/* ---------- Trạng thái thu gọn sidebar (off-canvas) ----------
   Thu gọn = sidebar trượt hoàn toàn khỏi màn hình (width 0, opacity 0),
   KHÔNG còn rail hẹp với chữ cái đầu. State sống ở provider bọc cả
   Sidebar lẫn AppHeader (FloatingAppShell) để nút mở lại ở Top Bar đọc
   được trạng thái. Phím tắt ⌘B / Ctrl+B bật/tắt. */
type SidebarCollapseValue = {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  toggleCollapsed: () => void;
};

const SidebarCollapseContext = createContext<SidebarCollapseValue>({
  collapsed: false,
  setCollapsed: () => {},
  toggleCollapsed: () => {},
});

export function useSidebarCollapse() {
  return useContext(SidebarCollapseContext);
}

export function SidebarCollapseProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsedState] = useState(false);
  const setCollapsed = useCallback((v: boolean) => setCollapsedState(v), []);
  const toggleCollapsed = useCallback(() => setCollapsedState((v) => !v), []);

  /* < 1280px: tự thu gọn sidebar về off-canvas (mở lại bằng nút ở Top Bar / ⌘B). */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const apply = () => setCollapsedState(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  /* ⌘B / Ctrl+B: bật/tắt sidebar (không bắt khi đang gõ trong ô nhập). */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      setCollapsedState((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(
    () => ({ collapsed, setCollapsed, toggleCollapsed }),
    [collapsed, setCollapsed, toggleCollapsed],
  );
  return <SidebarCollapseContext.Provider value={value}>{children}</SidebarCollapseContext.Provider>;
}

type NavItem = { label: string; href: string; perm?: string };
type NavGroup = {
  title: string;
  divider?: boolean;
  items: NavItem[];
  accordion?: { title: string; items: NavItem[] };
};

/* 4 nhóm điều hướng — giữ nguyên mọi route & phân quyền hiện có. */
const NAV: NavGroup[] = [
  {
    title: "Quản lý lớp học",
    items: [
      { label: "Danh sách lớp học", href: "/classes", perm: "classes" },
      { label: "Thống kê học phí", href: "/tuition", perm: "tuitionStats" },
      { label: "Điểm danh học sinh", href: "/attendance", perm: "attendance" },
      { label: "Nghiệm thu phòng", href: "/acceptance", perm: "acceptance" },
    ],
  },
  {
    title: "Quản lý nhân sự",
    items: [
      { label: "Nhân sự bộ phận", href: "/staff", perm: "staff" },
      { label: "Quản lý chấm công", href: "/staff-attendance", perm: "staffAttendance" },
    ],
  },
  {
    title: "Báo cáo & đối soát",
    items: [
      { label: "Báo cáo", href: "/report", perm: "report" },
      { label: "Đối soát lớp liên kết", href: "/settlement", perm: "settlement" },
    ],
  },
  {
    title: "Nghiên cứu & hệ thống",
    divider: true,
    items: [
      { label: "Nghiên cứu & PT phần mềm", href: "/under-construction" },
      { label: "Nghiên cứu & Tư vấn chính sách", href: "/under-construction" },
    ],
    accordion: {
      title: "Cài đặt",
      items: [
        { label: "Cài đặt chung", href: "/settings", perm: "settings" },
        { label: "Quản lý tài khoản", href: "/accounts", perm: "accounts" },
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

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]";

export default function Sidebar({
  permissions,
  username,
  avatar,
}: {
  permissions: string[];
  username: string;
  /* Ảnh đại diện (data URL) — null = chưa đặt, hiện chữ cái đầu. [AVATAR FEATURE] */
  avatar?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed, setCollapsed } = useSidebarCollapse();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(
    () => pathname.startsWith("/settings") || pathname.startsWith("/accounts"),
  );
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  /* Ảnh đại diện sidebar: prop `avatar` từ layout server là nguồn đúng sau
     reload/điều hướng; sau khi đổi ảnh ở /accounts, trang đó dispatch
     AVATAR_CHANGED_EVENT để sidebar cập nhật ngay mà không chờ
     router.refresh() fetch lại RSC (trước đây sidebar chỉ đổi khi RSC về,
     nên ảnh mới có thể không hiện dù DB đã lưu). */
  const [avatarState, setAvatarState] = useState<string | null>(avatar ?? null);
  useEffect(() => {
    setAvatarState(avatar ?? null);
  }, [avatar]);
  useEffect(() => {
    const onAvatarChanged = (e: Event) => {
      setAvatarState((e as CustomEvent<string | null>).detail ?? null);
    };
    window.addEventListener(AVATAR_CHANGED_EVENT, onAvatarChanged);
    return () => window.removeEventListener(AVATAR_CHANGED_EVENT, onAvatarChanged);
  }, []);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { dark, toggle: toggleTheme } = useTheme();

  /* Mobile (<768px): mở/đóng drawer qua event từ nút menu ở AppHeader. */
  useEffect(() => {
    const onToggle = () => setDrawerOpen((v) => !v);
    window.addEventListener(SIDEBAR_DRAWER_EVENT, onToggle);
    return () => window.removeEventListener(SIDEBAR_DRAWER_EVENT, onToggle);
  }, []);

  /* Đổi trang thì đóng drawer mobile. */
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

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

  const isAdmin =
    username === "admin" || permissions.includes("accounts");
  const role = isAdmin ? "Quản trị viên" : "Nhân viên";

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

  const linkClass = (active: boolean) =>
    `flex h-8 items-center gap-2.5 rounded-full border px-3 text-[13.5px] leading-none transition-all duration-200 ease-[var(--ease-snap)] ${focusRing} ${
      active
        ? "border-transparent bg-[var(--surface-sheet)] font-semibold text-[var(--ink-primary)] shadow-[var(--panel-shadow)]"
        : "border-transparent font-normal text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
    }`;

  /* Mục con của Cài đặt: thấp hơn (30px), chữ nhỏ hơn, thụt vào. */
  const subLinkClass = (active: boolean) =>
    `flex h-[30px] items-center gap-2.5 rounded-full border px-3 pl-6 text-[13px] leading-none transition-all duration-200 ease-[var(--ease-snap)] ${focusRing} ${
      active
        ? "border-transparent bg-[var(--surface-sheet)] font-semibold text-[var(--ink-primary)] shadow-[var(--panel-shadow)]"
        : "border-transparent font-normal text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
    }`;

  /* Predictive prefetch — warm the route on hover / keyboard focus. */
  const prefetch = (href: string) => ({
    onMouseEnter: () => router.prefetch(href),
    onFocus: () => router.prefetch(href),
  });

  const visibleGroups = NAV.map((g) => {
    const items = g.items.filter((it) => hasPerm(permissions, it.perm));
    const accItems = (g.accordion?.items || []).filter((it) => hasPerm(permissions, it.perm));
    return { ...g, items, accItems };
  }).filter((g) => g.items.length > 0 || g.accItems.length > 0);

  return (
    <>
      {/* Lớp nền khi drawer mobile mở */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        className={`glass-bubble fixed bottom-3 left-3 top-3 z-50 flex w-[252px] shrink-0 flex-col rounded-[24px] p-3 transition-all duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] md:sticky md:top-3 md:z-auto md:h-[calc(100vh-24px)] ${
          drawerOpen ? "translate-x-0" : "-translate-x-[calc(100%+16px)] md:translate-x-0"
        } ${
          collapsed
            ? "md:-mr-6 md:w-0 md:overflow-hidden md:p-0 md:opacity-0 md:pointer-events-none"
            : "md:w-[252px]"
        }`}
      >
        {/* Brand header: 32×32 accent monogram Đ + "Đắc Thành" 16px */}
        <div className="mb-2 flex h-11 shrink-0 items-center gap-2.5 px-1">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[15px] font-bold"
            style={{ background: "var(--accent-bg)", color: "var(--accent-ink)" }}
          >
            Đ
          </div>
          <p className="min-w-0 flex-1 truncate text-[16px] font-semibold text-[var(--ink-primary)]">
            Đắc Thành
          </p>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Thu gọn sidebar"
            title="Thu gọn sidebar (⌘B)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] ${focusRing}`}
          >
            <Icon d={ICONS.panelLeftClose} className="h-[18px] w-[18px]" />
          </button>
        </div>

        <nav className="no-scrollbar flex-1 overflow-y-auto px-0.5 pb-3">
          {visibleGroups.map((g, gi) => (
            <div key={g.title}>
              {g.divider && (
                <div className="mx-1 mb-1 mt-3.5 border-t border-[var(--border-subtle)]" aria-hidden="true" />
              )}
              <p
                className={`mb-1 px-3 text-[11px] font-medium text-[var(--ink-muted)] ${
                  gi === 0 ? "mt-1" : g.divider ? "mt-0" : "mt-3.5"
                }`}
              >
                {g.title}
              </p>
              {g.items.map((it) => {
                const active = isActive(it.href);
                return (
                  <Link
                    key={it.href + it.label}
                    href={it.href}
                    title={it.label}
                    {...prefetch(it.href)}
                    className={`${linkClass(active)} mb-0.5`}
                  >
                    <span className="truncate whitespace-nowrap">{it.label}</span>
                  </Link>
                );
              })}
              {g.accordion && g.accItems.length > 0 && (
                <div className="mb-0.5">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((v) => !v)}
                    title={g.accordion.title}
                    aria-expanded={settingsOpen}
                    className={`flex h-8 w-full items-center justify-between gap-2.5 rounded-full border px-3 text-[13.5px] leading-none transition-all duration-200 ease-[var(--ease-snap)] ${focusRing} ${
                      g.accItems.some((it) => isActive(it.href))
                        ? "border-transparent bg-[var(--surface-sheet)] font-semibold text-[var(--ink-primary)] shadow-[var(--panel-shadow)]"
                        : "border-transparent font-normal text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <span className="truncate whitespace-nowrap">{g.accordion.title}</span>
                    <Icon
                      d={ICONS.chevron}
                      className={`h-4 w-4 shrink-0 transition-transform duration-200 ${settingsOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  <div className="accordion-grid" data-open={settingsOpen}>
                    <div>
                      <div className="ml-2.5 mt-0.5 space-y-0.5 border-l border-[var(--border-subtle)]">
                        {g.accItems.map((it) => {
                          const active = isActive(it.href);
                          return (
                            <Link
                              key={it.href}
                              href={it.href}
                              title={it.label}
                              {...prefetch(it.href)}
                              className={subLinkClass(active)}
                            >
                              <span className="truncate whitespace-nowrap">{it.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* Footer: trigger tài khoản text-only + popover */}
        <div ref={userMenuRef} className="relative shrink-0 border-t border-[var(--border-subtle)] pt-2">
          {userMenuOpen && (
            <div className="glass-bubble absolute bottom-[calc(100%+8px)] left-0 right-0 z-50 w-auto rounded-[20px] p-1.5">
              <p className="truncate px-2.5 py-2 text-[13.5px] leading-5 text-[var(--ink-secondary)]">
                <span className="font-medium text-[var(--ink-primary)]">{username}</span>
                {" · "}
                {role}
              </p>
              <button
                type="button"
                onClick={toggleTheme}
                role="switch"
                aria-checked={dark}
                aria-label="Chuyển giao diện sáng / tối"
                className={`flex w-full items-center justify-between rounded-full px-2.5 py-2 text-left text-[13.5px] text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] ${focusRing}`}
              >
                <span>Sáng / Tối</span>
                <span
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 ${dark ? "bg-[var(--accent-soft-ink)]" : "bg-[var(--border-default)]"}`}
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
                {...prefetch("/accounts")}
                className={`flex items-center rounded-full px-2.5 py-2 text-[13.5px] text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] ${focusRing}`}
              >
                Cài đặt tài khoản
              </Link>
              <div className="my-1 border-t border-[var(--border-subtle)]" aria-hidden="true" />
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className={`flex w-full items-center rounded-full px-2.5 py-2 text-left text-[13.5px] font-medium text-[var(--danger)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] ${focusRing}`}
              >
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
            className={`flex w-full items-center gap-2 rounded-full px-2 py-2 text-left transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] ${focusRing}`}
          >
            {/* [AVATAR FEATURE] Vòng tròn ảnh đại diện; chưa có ảnh thì chữ cái đầu. */}
            <AvatarBadge avatar={avatarState} name={username} size={32} />
            <span className="min-w-0 flex-1 truncate text-[13.5px] text-[var(--ink-secondary)]">
              <span className="font-medium text-[var(--ink-primary)]">{username}</span>
              {" · "}
              {role}
            </span>
            <Icon
              d={ICONS.chevronUp}
              className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${userMenuOpen ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </aside>
    </>
  );
}
