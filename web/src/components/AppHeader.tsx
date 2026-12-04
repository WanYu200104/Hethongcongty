"use client";

import { usePathname } from "next/navigation";
import { toggleSidebarDrawer, useSidebarCollapse } from "@/components/Sidebar";
import { useTopBarActions } from "@/components/TopBarActions";

/* ---------- Breadcrumb theo route ---------- */
type Crumb = { group: string; page: string };
const CRUMBS: Record<string, Crumb> = {
  "/classes": { group: "Quản lý lớp học", page: "Danh sách lớp học" },
  "/tuition": { group: "Quản lý lớp học", page: "Thống kê học phí" },
  "/attendance": { group: "Quản lý lớp học", page: "Điểm danh học sinh" },
  "/acceptance": { group: "Quản lý lớp học", page: "Nghiệm thu phòng" },
  "/staff": { group: "Quản lý nhân sự", page: "Nhân sự bộ phận" },
  "/staff-attendance": { group: "Quản lý nhân sự", page: "Quản lý chấm công" },
  "/report": { group: "Báo cáo & đối soát", page: "Báo cáo" },
  "/settlement": { group: "Báo cáo & đối soát", page: "Đối soát lớp liên kết" },
  "/settings": { group: "Nghiên cứu & hệ thống", page: "Cài đặt chung" },
  "/accounts": { group: "Nghiên cứu & hệ thống", page: "Quản lý tài khoản" },
  "/students": { group: "Quản lý lớp học", page: "Học sinh" },
  "/under-construction": { group: "Nghiên cứu & hệ thống", page: "Đang xây dựng" },
};

function crumbsFor(pathname: string): Crumb {
  if (CRUMBS[pathname]) return CRUMBS[pathname];
  if (pathname.startsWith("/classes/")) return { group: "Quản lý lớp học", page: "Chi tiết lớp" };
  if (pathname.startsWith("/students/")) return { group: "Quản lý lớp học", page: "Hồ sơ học sinh" };
  if (pathname.startsWith("/staff/")) return { group: "Quản lý nhân sự", page: "Chi tiết nhân sự" };
  return { group: "Hệ thống đào tạo", page: "Trang chính" };
}

/* Floating glass top bar — h-56px, pill, sticky top-3.
   No search bar, no notification bell (per spec). Page actions arrive via
   the TopBarActions context (see TopBarActions.tsx). */
export default function AppHeader() {
  const pathname = usePathname();
  const crumb = crumbsFor(pathname);
  const { actions } = useTopBarActions();
  const { collapsed, setCollapsed } = useSidebarCollapse();

  return (
    <header className="glass-bubble sticky top-3 z-30 flex h-[56px] shrink-0 items-center gap-3 rounded-full px-5">
      {/* Nút mở drawer sidebar — chỉ hiện trên mobile */}
      <button
        type="button"
        onClick={toggleSidebarDrawer}
        aria-label="Mở menu"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] md:hidden"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          className="h-[18px] w-[18px]"
          aria-hidden="true"
        >
          <path d="M4 7h16 M4 12h16 M4 17h16" />
        </svg>
      </button>
      {/* Nút mở lại sidebar — chỉ hiện trên desktop khi sidebar đang thu gọn */}
      {collapsed && (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Mở sidebar"
          title="Mở sidebar (⌘B)"
          className="glass-bubble hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] md:flex"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-[18px] w-[18px]"
            aria-hidden="true"
          >
            <path d="M3 3h18v18H3z M9 3v18 M14.5 10.5l2.5 1.5-2.5 1.5" />
          </svg>
        </button>
      )}
      {/* Breadcrumb — chỉ còn "Nhóm / Trang" */}
      <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px]">
        <span className="truncate whitespace-nowrap text-[var(--ink-muted)]">{crumb.group}</span>
        <span className="shrink-0 text-[var(--ink-muted)]" aria-hidden="true">
          /
        </span>
        <span className="truncate whitespace-nowrap font-medium text-[var(--ink-primary)]">
          {crumb.page}
        </span>
      </nav>
      {/* Page action slot (pages render <TopBarActions>…</TopBarActions>) */}
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
