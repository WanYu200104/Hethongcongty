"use client";

import { usePathname } from "next/navigation";
import { toggleSidebarDrawer } from "@/components/Sidebar";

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

export default function AppHeader() {
  const pathname = usePathname();
  const crumb = crumbsFor(pathname);

  return (
    <header className="sticky top-0 z-40 flex h-[52px] items-center gap-3 border-b border-[var(--border-subtle)] bg-white/85 px-4 backdrop-blur-md dark:bg-[#191715]/85 md:px-6">
      {/* Nút mở drawer sidebar — chỉ hiện trên mobile */}
      <button
        type="button"
        onClick={toggleSidebarDrawer}
        aria-label="Mở menu"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] md:hidden"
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
      {/* Breadcrumb — chỉ còn "Nhóm / Trang" */}
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
        <span className="truncate whitespace-nowrap text-[var(--ink-muted)]">{crumb.group}</span>
        <span className="shrink-0 text-[var(--ink-muted)]" aria-hidden="true">
          /
        </span>
        <span className="truncate whitespace-nowrap font-medium text-[var(--ink-primary)]">
          {crumb.page}
        </span>
      </nav>
    </header>
  );
}
