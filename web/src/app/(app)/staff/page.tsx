"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { apiFetch, EmptyState } from "@/components/ui";
import { TopBarActions } from "@/components/TopBarActions";
import StaffFormModal from "./StaffFormModal";

export const dynamic = "force-dynamic";

type StaffListItem = {
  id: number;
  name: string;
  role: string;
  subjects: string[];
  status: string;
};

export default function StaffListPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);

  const { data: staff = [], isPending } = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<StaffListItem[]>("/api/staff"),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-6">
      <TopBarActions>
        <button type="button" className="btn-primary" onClick={() => setShowForm(true)}>
          + Thêm nhân sự
        </button>
      </TopBarActions>

      <div className="flex items-center gap-2">
        <h1 className="text-[20px] font-semibold text-[var(--ink-primary)]">Nhân sự</h1>
        <span className="text-[14px] text-[var(--ink-muted)]">{staff.length} người</span>
      </div>

      {isPending ? (
        <p className="p-3 text-[14px] text-[var(--ink-muted)]">Đang tải…</p>
      ) : staff.length === 0 ? (
        <EmptyState title="Chưa có nhân sự nào" hint="Bấm “Thêm nhân sự” để tạo hồ sơ đầu tiên." />
      ) : (
        <div className="soft-panel overflow-x-auto rounded-[22px]">
          <table className="w-full min-w-[520px] text-[14px]">
            <thead>
              <tr className="border-b border-[var(--hairline)] text-left text-xs uppercase text-[var(--ink-muted)]">
                <th className="px-4 py-2.5 font-medium">Họ và tên</th>
                <th className="px-4 py-2.5 font-medium">Vai trò</th>
                <th className="px-4 py-2.5 font-medium">Môn dạy</th>
                <th className="px-4 py-2.5 font-medium">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr
                  key={s.id}
                  className="cursor-pointer border-b border-[var(--hairline)] transition-colors last:border-0 hover:bg-[var(--surface-hover)]"
                  onClick={() => router.push(`/staff/${s.id}`)}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium text-[var(--ink-primary)]">{s.name}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{s.role}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{s.subjects.length ? s.subjects.join(", ") : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{s.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <StaffFormModal
          initial={null}
          onClose={() => setShowForm(false)}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ["staff"] })}
        />
      )}
    </div>
  );
}
