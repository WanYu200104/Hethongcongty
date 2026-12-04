"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, EmptyState, Select, toast } from "@/components/ui";
import { formatVND } from "@/components/ui/format";
import { TopBarActions } from "@/components/TopBarActions";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import HorizontalScrollBoard from "@/components/ui/HorizontalScrollBoard";

export const dynamic = "force-dynamic";

const STATUS_OPTIONS = [
  { value: "", label: "—" },
  { value: "present", label: "Đi dạy" },
  { value: "online", label: "Dạy online" },
  { value: "makeup", label: "Dạy bù" },
  { value: "excused", label: "Nghỉ có phép" },
  { value: "unexcused", label: "Nghỉ không phép" },
];

type Cell = { date: string; status: string; derived: string };
type AttendanceRow = {
  staffId: number;
  name: string;
  role: string;
  cells: Cell[];
  totalSessions: number;
  salary: number;
};
type AttendanceData = {
  month: string;
  days: { date: string; weekday: number; day: number }[];
  rows: AttendanceRow[];
};

function currentMonthValue(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthKey(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

export default function StaffAttendancePage() {
  const queryClient = useQueryClient();
  const [monthValue, setMonthValue] = useState<MonthValue>(currentMonthValue());
  const month = monthKey(monthValue);

  const { data, isPending } = useQuery({
    queryKey: ["staff-attendance", month],
    queryFn: () => apiFetch<AttendanceData>(`/api/staff-attendance?month=${month}`),
    placeholderData: keepPreviousData,
  });
  const days = data?.days ?? [];
  const rows = data?.rows ?? [];

  const mut = useMutation({
    mutationFn: (args: { staffId: number; date: string; status: string }) =>
      apiFetch("/api/staff-attendance", {
        method: "POST",
        body: JSON.stringify(args),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["staff-attendance", month] }),
    onError: (e) => toast(e instanceof Error ? e.message : "Không lưu được chấm công", "error"),
  });

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={monthValue} onChange={setMonthValue} />
      </TopBarActions>

      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[20px] font-semibold text-[var(--ink-primary)]">Chấm công</h1>
      </div>

      {isPending && !data ? (
        <p className="p-3 text-[14px] text-[var(--ink-muted)]">Đang tải…</p>
      ) : rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu chấm công tháng này" hint="Thử chọn tháng khác." />
      ) : (
        <div className="soft-panel min-w-0 max-w-full">
          <HorizontalScrollBoard minWidth={`${200 + days.length * 64 + 84 + 120}px`}>
            <table className="w-full border-collapse text-[14px] leading-[1.45] text-[var(--ink-primary)]">
              <thead>
                <tr className="border-b border-[var(--hairline)]">
                  <th className="sticky left-0 z-20 min-w-[160px] whitespace-nowrap border-r border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-muted)] shadow-[4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                    Giáo viên / Trợ giảng
                  </th>
                  {days.map((d) => (
                    <th
                      key={d.date}
                      className={`min-w-16 px-1 py-2 text-center text-xs font-medium ${d.weekday === 7 ? "text-[#B3402A]" : "text-[var(--ink-muted)]"}`}
                    >
                      {d.day}
                      <span className="block text-[10px] font-normal normal-case">
                        {d.weekday === 7 ? "CN" : `T${d.weekday + 1}`}
                      </span>
                    </th>
                  ))}
                  <th className="sticky right-[120px] z-20 min-w-[84px] border-l border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-2.5 text-right text-xs font-medium text-[var(--ink-muted)] shadow-[-4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                    Buổi
                  </th>
                  <th className="sticky right-0 z-20 w-[120px] min-w-[120px] bg-[var(--surface-sheet)] px-3 py-2.5 text-right text-xs font-medium text-[var(--ink-muted)]">
                    Lương tạm tính
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={r.staffId} className="border-b border-[var(--hairline)] last:border-0 hover:bg-[var(--surface-hover)]">
                    <td className="sticky left-0 z-20 min-w-[160px] whitespace-nowrap border-r border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-1.5 shadow-[4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                      <span className="block font-medium">{r.name}</span>
                      <span className="block text-xs text-[var(--ink-muted)]">{r.role}</span>
                    </td>
                    {r.cells.map((c) => (
                      <td key={c.date} className="px-0.5 py-1 text-center">
                        <Select
                          ariaLabel={`Chấm công ${r.name} ngày ${c.date}`}
                          size="sm"
                          dropUp={ri >= rows.length / 2}
                          popoverClassName="min-w-[132px]"
                          buttonClassName={`flex h-7 w-full items-center justify-between gap-0.5 rounded border bg-[var(--bg-input)] px-0.5 py-1 text-[11px] ${
                            c.status === "unexcused"
                              ? "border-[#B3402A] text-[#B3402A]"
                              : c.status === "excused"
                                ? "border-[#C79A3B] text-[var(--ink-primary)]"
                                : c.status
                                  ? "border-[var(--accent-soft-ink)]/50 text-[var(--ink-primary)]"
                                  : "border-[var(--border-subtle)] text-[var(--ink-muted)]"
                          }`}
                          value={c.status}
                          options={STATUS_OPTIONS}
                          onChange={(v) =>
                            mut.mutate({ staffId: r.staffId, date: c.date, status: String(v) || "none" })
                          }
                        />
                      </td>
                    ))}
                    <td className="sticky right-[120px] z-20 min-w-[84px] border-l border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-1.5 text-right shadow-[-4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                      <span className="tnum text-[15px] font-medium">{r.totalSessions}</span>
                    </td>
                    <td className="sticky right-0 z-20 w-[120px] min-w-[120px] bg-[var(--surface-sheet)] px-3 py-1.5 text-right">
                      <span className="tnum whitespace-nowrap text-[15px]">{formatVND(r.salary)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollBoard>
        </div>
      )}

      <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Ô có buổi dạy theo lịch được điền sẵn “Đi dạy”; chỉ cần sửa ngày nào khác đi. Nghỉ đột xuất: vào lớp để hủy
        buổi hoặc xếp giáo viên dạy thay — học phí, lương và tiền phòng tự tính lại.
      </p>
    </div>
  );
}
