"use client";

import { useEffect, useState } from "react";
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
};

type NavItem = { label: string; href: string; perm?: string; icon: string };
type NavGroup = {
  title: string;
  icon: string;
  href?: string; // nhóm chỉ là trang "Đang xây dựng"
  subgroups?: { title: string; items: NavItem[] }[];
  items?: NavItem[];
};

const NAV: NavGroup[] = [
  {
    title: "Đào tạo và Truyền thông",
    icon: "classes",
    subgroups: [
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
        title: "Báo cáo",
        items: [
          { label: "Báo cáo", href: "/report", perm: "report", icon: "report" },
          { label: "Đối soát lớp liên kết", href: "/settlement", perm: "settlement", icon: "settlement" },
        ],
      },
    ],
  },
  {
    title: "Nghiên cứu và phát triển phần mềm",
    icon: "flask",
    href: "/under-construction",
  },
  {
    title: "Nghiên cứu và Tư vấn chính sách",
    icon: "briefcase",
    href: "/under-construction",
  },
  {
    title: "Cài đặt",
    icon: "settings",
    items: [
      { label: "Cài đặt chung", href: "/settings", perm: "settings", icon: "settings" },
      { label: "Quản lý tài khoản", href: "/accounts", perm: "accounts", icon: "accounts" },
    ],
  },
];

function hasPerm(permissions: string[], perm?: string) {
  return !perm || permissions.includes(perm);
}

export function ThemeToggle() {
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
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      title={dark ? "Giao diện sáng" : "Giao diện tối"}
      className="btn-ghost px-3 py-2"
    >
      {dark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="h-5 w-5" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
      )}
    </button>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const logout = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      /* vẫn chuyển về trang đăng nhập */
    }
    router.push("/login");
    router.refresh();
  };
  return (
    <button type="button" onClick={logout} disabled={busy} className="btn-ghost px-3 py-2">
      Đăng xuất
    </button>
  );
}

export default function Sidebar({
  permissions,
  username,
}: {
  permissions: string[];
  username: string;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    "Đào tạo và Truyền thông": true,
    "Cài đặt": true,
  });

  const toggleGroup = (title: string) =>
    setOpenGroups((prev) => ({ ...prev, [title]: prev[title] === false ? true : false }));

  const linkClass = (href: string) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
      pathname === href || pathname.startsWith(href + "/")
        ? "bg-brand-700 font-medium text-white dark:bg-brand-600"
        : "text-stone-700 hover:bg-brand-100 dark:text-stone-200 dark:hover:bg-brand-800"
    }`;

  const visibleGroups = NAV.map((g) => {
    if (g.href) return g; // nhóm 2, 3: trang "Đang xây dựng", luôn hiện
    const subgroups = (g.subgroups || [])
      .map((sg) => ({ ...sg, items: sg.items.filter((it) => hasPerm(permissions, it.perm)) }))
      .filter((sg) => sg.items.length > 0);
    const items = (g.items || []).filter((it) => hasPerm(permissions, it.perm));
    return { ...g, subgroups, items };
  }).filter(
    (g) => g.href || (g.subgroups && g.subgroups.length > 0) || (g.items && g.items.length > 0),
  );

  return (
    <aside
      className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-brand-200 bg-brand-100/70 transition-all dark:border-brand-800 dark:bg-brand-900 ${
        collapsed ? "w-[4.5rem]" : "w-72"
      }`}
    >
      {/* Header sidebar: 2 dòng */}
      <div className="flex items-center gap-2 border-b border-brand-200 px-4 py-4 dark:border-brand-800">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-lg font-bold text-white dark:bg-brand-600">
          Đ
        </div>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-brand-900 dark:text-brand-100">
              Công ty TNHH
            </p>
            <p className="truncate text-sm font-semibold text-brand-900 dark:text-brand-100">
              Đào tạo Đắc Thành
            </p>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {visibleGroups.map((g) => {
          if (g.href) {
            return (
              <Link
                key={g.title}
                href={g.href}
                title={g.title}
                className={`${linkClass(g.href)} mb-1 ${collapsed ? "justify-center px-2" : ""}`}
              >
                <Icon d={ICONS[g.icon]} />
                {!collapsed && <span className="leading-snug">{g.title}</span>}
              </Link>
            );
          }
          const open = openGroups[g.title] !== false;
          return (
            <div key={g.title} className="mb-1">
              <button
                type="button"
                onClick={() => toggleGroup(g.title)}
                title={g.title}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-brand-900 hover:bg-brand-100 dark:text-brand-100 dark:hover:bg-brand-800 ${
                  collapsed ? "justify-center px-2" : "justify-between"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon d={ICONS[g.icon]} />
                  {!collapsed && <span className="leading-snug">{g.title}</span>}
                </span>
                {!collapsed && (
                  <span
                    className={`transition-transform ${open ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  >
                    <Icon d={ICONS.chevron} className="h-4 w-4" />
                  </span>
                )}
              </button>
              {open && (
                <div className={collapsed ? "" : "ml-2 border-l border-brand-200 pl-2 dark:border-brand-800"}>
                  {(g.subgroups || []).map((sg) => (
                    <div key={sg.title} className="mt-1">
                      {!collapsed && (
                        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                          {sg.title}
                        </p>
                      )}
                      {sg.items.map((it) => (
                        <Link
                          key={it.href}
                          href={it.href}
                          title={it.label}
                          className={`${linkClass(it.href)} ${collapsed ? "justify-center px-2" : ""}`}
                        >
                          <Icon d={ICONS[it.icon]} />
                          {!collapsed && <span>{it.label}</span>}
                        </Link>
                      ))}
                    </div>
                  ))}
                  {(g.items || []).map((it) => (
                    <Link
                      key={it.href}
                      href={it.href}
                      title={it.label}
                      className={`${linkClass(it.href)} ${collapsed ? "justify-center px-2" : ""}`}
                    >
                      <Icon d={ICONS[it.icon]} />
                      {!collapsed && <span>{it.label}</span>}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-brand-200 p-2 dark:border-brand-800">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar"}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-stone-600 hover:bg-brand-100 dark:text-stone-300 dark:hover:bg-brand-800"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <path d={collapsed ? "M9 18l6-6-6-6" : "M15 18l-6-6 6-6"} />
          </svg>
          {!collapsed && <span className="truncate">{username}</span>}
        </button>
      </div>
    </aside>
  );
}
