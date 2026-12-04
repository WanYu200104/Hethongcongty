"use client";

import { useState } from "react";
import Link from "next/link";
import StatusBubble from "@/components/ui/StatusBubble";

export const dynamic = "force-dynamic";

/* Hai mục sidebar "Nghiên cứu & PT phần mềm" và "Nghiên cứu & Tư vấn
   chính sách" đều trỏ tới cùng một URL (/under-construction) nên trang
   này hiển thị cả hai mảng dưới dạng hai nhóm thu gọn được. Hiện chưa có
   dự án nghiên cứu nào trong hệ thống — trang chỉ trình bày trạng thái
   trống một cách trung thực, không bịa dự án, người phụ trách hay mốc
   thời gian. */

const AREAS = [
  {
    id: "software",
    title: "Nghiên cứu & PT phần mềm",
    emptyLine: "Chưa có dự án nào.",
    note: "Bộ phận đang chuẩn bị các dự án phần mềm — danh sách sẽ xuất hiện ở đây khi có dự án đầu tiên.",
  },
  {
    id: "policy",
    title: "Nghiên cứu & Tư vấn chính sách",
    emptyLine: "Chưa có dự án nào.",
    note: "Bộ phận đang chuẩn bị các dự án tư vấn chính sách — danh sách sẽ xuất hiện ở đây khi có dự án đầu tiên.",
  },
] as const;

function ResearchGroup({ area }: { area: (typeof AREAS)[number] }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="soft-panel overflow-hidden rounded-[22px]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-halo)]"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[var(--ink-primary)]">
            {area.title}
          </span>
        </span>
        <StatusBubble tone="slate">Chưa có dự án</StatusBubble>
        <span
          aria-hidden="true"
          className={`shrink-0 text-[12px] text-[var(--ink-muted)] transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          ▾
        </span>
      </button>
      {open && (
        <div className="border-t border-[var(--hairline)] px-5 py-6 text-center">
          <p className="text-[14px] font-medium text-[var(--ink-primary)]">{area.emptyLine}</p>
          <p className="mx-auto mt-1 max-w-md text-[13.5px] leading-[1.5] text-[var(--ink-muted)]">
            {area.note}
          </p>
        </div>
      )}
    </section>
  );
}

export default function UnderConstructionPage() {
  return (
    <div className="mx-auto max-w-[920px] space-y-6">
      <p className="text-[14px] leading-[1.5] text-[var(--ink-muted)]">
        Các dự án nghiên cứu của trung tâm sẽ được liệt kê tại đây theo từng mảng.
      </p>
      {AREAS.map((area) => (
        <ResearchGroup key={area.id} area={area} />
      ))}
      <div className="pt-2">
        <Link href="/classes" className="btn-ghost">
          Về danh sách lớp học
        </Link>
      </div>
    </div>
  );
}
