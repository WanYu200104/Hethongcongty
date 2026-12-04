"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, EmptyState, toast } from "@/components/ui";
import { formatVND } from "@/components/ui/format";
import { TopBarActions } from "@/components/TopBarActions";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import HorizontalScrollBoard from "@/components/ui/HorizontalScrollBoard";

export const dynamic = "force-dynamic";

/* POST /api/staff-attendance ghi {staffId, date, status}; trang này dùng
   đúng các giá trị đã dùng từ trước (đồng nhất với điểm danh học sinh,
   thêm "makeup" cho dạy bù): present | online | makeup | excused |
   unexcused, rỗng = chưa xác nhận. Không thêm trạng thái mới. */
type MarkStatus = "" | "present" | "excused" | "unexcused" | "online" | "makeup";

const STATUS_META: Record<MarkStatus, { label: string; short: string; bg: string; ink: string }> = {
  "": { label: "Chưa xác nhận", short: "–", bg: "var(--surface-track)", ink: "var(--ink-muted)" },
  present: { label: "Đi dạy", short: "D", bg: "var(--status-green-bg)", ink: "var(--status-green-ink)" },
  online: { label: "Dạy online", short: "O", bg: "var(--status-blue-bg)", ink: "var(--status-blue-ink)" },
  makeup: { label: "Dạy bù", short: "B", bg: "var(--status-amber-bg)", ink: "var(--status-amber-ink)" },
  excused: { label: "Nghỉ có phép", short: "P", bg: "var(--status-purple-bg)", ink: "var(--status-purple-ink)" },
  unexcused: { label: "Nghỉ không phép", short: "K", bg: "var(--status-red-bg)", ink: "var(--status-red-ink)" },
};

const CYCLE: MarkStatus[] = ["", "present", "online", "makeup", "excused", "unexcused"];
/* Chú giải: 5 trạng thái có thể chấm (không gồm "Chưa xác nhận"). */
const LEGEND: MarkStatus[] = ["present", "online", "makeup", "excused", "unexcused"];

type AttendanceRow = { staffId: number; name: string; marks: Record<string, string> };
type StaffLite = { id: number; name: string; salaryPerSession?: number | null };
type StaffData = { rows: AttendanceRow[]; salaries: Record<number, number> };

function currentMonthValue(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthKey(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

function daysOfMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function MatrixSkeleton() {
  return (
    <div className="soft-panel overflow-hidden p-4" aria-hidden="true">
      <div className="skeleton mb-3 h-[20px] w-[240px]" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="skeleton mb-2 h-[32px] w-full" />
      ))}
    </div>
  );
}

export default function StaffAttendancePage() {
  const [monthValue, setMonthValue] = useState<MonthValue>(currentMonthValue());
  const month = monthKey(monthValue);
  const [highlight, setHighlight] = useState<MarkStatus | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const days = useMemo(() => daysOfMonth(month), [month]);

  const { data, isLoading } = useQuery({
    queryKey: ["staff-attendance", month],
    queryFn: async (): Promise<StaffData> => {
      const [att, staff] = await Promise.all([
        apiFetch<{ month: string; days: string[]; rows: AttendanceRow[] }>(
          `/api/staff-attendance?month=${month}`,
        ),
        apiFetch<StaffLite[]>("/api/staff"),
      ]);
      const map: Record<number, number> = {};
      staff.forEach((s) => {
        if (s.salaryPerSession != null) map[s.id] = s.salaryPerSession;
      });
      return { rows: att.rows, salaries: map };
    },
    placeholderData: keepPreviousData,
  });

  const rows = data?.rows ?? [];
  const salaries = data?.salaries ?? {};

  const toggleMutation = useMutation({
    mutationFn: ({ staffId, date, status }: { staffId: number; date: string; status: MarkStatus }) =>
      apiFetch("/api/staff-attendance", {
        method: "POST",
        body: JSON.stringify({ staffId, date, status }),
      }),
    onMutate: async ({ staffId, date, status }) => {
      const key = `${staffId}:${date}`;
      setSavingCell(key);
      await queryClient.cancelQueries({ queryKey: ["staff-attendance", month] });
      const prev = queryClient.getQueryData<StaffData>(["staff-attendance", month]);
      queryClient.setQueryData<StaffData>(["staff-attendance", month], (old) =>
        old
          ? {
              ...old,
              rows: old.rows.map((r) =>
                r.staffId === staffId
                  ? { ...r, marks: { ...r.marks, [date]: status } }
                  : r,
              ),
            }
          : old,
      );
      return { prev };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["staff-attendance", month], ctx.prev);
      toast(e instanceof Error ? e.message : "Không lưu được chấm công", "error");
    },
    onSettled: () => setSavingCell(null),
  });

  const cycleCell = (staffId: number, date: string) => {
    const row = rows.find((r) => r.staffId === staffId);
    if (!row) return;
    const current = (row.marks[date] || "") as MarkStatus;
    const next = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
    toggleMutation.mutate({ staffId, date, status: next });
  };

  const summary = (row: AttendanceRow) => {
    const counts: Record<MarkStatus, number> = {
      "": 0,
      present: 0,
      excused: 0,
      unexcused: 0,
      online: 0,
      makeup: 0,
    };
    Object.values(row.marks).forEach((v) => {
      const k = (v || "") as MarkStatus;
      if (k in counts) counts[k] += 1;
    });
    const taught = counts.present + counts.online + counts.makeup;
    const salary = salaries[row.staffId];
    return { counts, taught, estimated: salary != null ? taught * salary : null };
  };

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={monthValue} onChange={setMonthValue} />
      </TopBarActions>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[20px] font-semibold text-[var(--ink-primary)]">Chấm công nhân sự</h1>
        <button
          type="button"
          aria-label="Hướng dẫn chấm công"
          title="Bấm vào một ô để đổi trạng thái của ngày đó."
          className="glass-bubble flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          ?
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {LEGEND.map((k) => {
          const active = highlight === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={active}
              onClick={() => setHighlight(active ? null : k)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-all duration-150 ease-[var(--ease-snap)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${active ? "ring-2 ring-[var(--focus-halo)]" : "hover:opacity-80"}`}
              style={{ background: STATUS_META[k].bg, color: STATUS_META[k].ink }}
            >
              <span className="tnum inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-sheet)] text-[11px] font-semibold">
                {STATUS_META[k].short}
              </span>
              {STATUS_META[k].label}
            </button>
          );
        })}
        {highlight && (
          <button
            type="button"
            onClick={() => setHighlight(null)}
            className="inline-flex items-center rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            Bỏ lọc ×
          </button>
        )}
      </div>

      {isLoading && !data ? (
        <MatrixSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu chấm công tháng này" hint="Thử chọn tháng khác." />
      ) : (
        <div className="soft-panel min-w-0 max-w-full">
          <HorizontalScrollBoard minWidth={`${200 + days.length * 40 + 84 + 120}px`}>
          <table className="w-full border-collapse text-[15px] leading-[1.45] text-[var(--ink-primary)]">
            <thead>
              <tr className="border-b border-[var(--hairline)]">
                <th className="sticky left-0 z-20 min-w-[200px] whitespace-nowrap border-r border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-muted)] shadow-[4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                  Nhân sự
                </th>
                {days.map((d) => {
                  const date = new Date(d + "T00:00:00");
                  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                  return (
                    <th
                      key={d}
                      className={`w-[40px] min-w-[40px] px-1 py-2 text-center text-xs font-medium tabular-nums text-[var(--ink-muted)] ${isWeekend ? "bg-[var(--surface-subtle)]" : ""}`}
                      title={d}
                    >
                      <span className="block text-[10px] font-normal">{WEEKDAYS[date.getDay()]}</span>
                      {date.getDate()}
                    </th>
                  );
                })}
                <th className="sticky right-[120px] z-20 min-w-[84px] border-l border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-2.5 text-right text-xs font-medium text-[var(--ink-muted)] shadow-[-4px_0_12px_-6px_rgba(0,0,0,0.08)]">
                  Tổng công
                </th>
                <th className="sticky right-0 z-20 w-[120px] min-w-[120px] bg-[var(--surface-sheet)] px-3 py-2.5 text-right text-xs font-medium text-[var(--ink-muted)]">
                  Lương tạm tính
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const s = summary(row);
                return (
                  <tr key={row.staffId} className="group border-b border-[var(--hairline)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)]">
                    <td className="sticky left-0 z-20 min-w-[200px] whitespace-nowrap border-r border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-3 font-medium shadow-[4px_0_12px_-6px_rgba(0,0,0,0.08)] group-hover:bg-[var(--surface-hover)]">
                      {row.name}
                    </td>
                    {days.map((d) => {
                      const status = (row.marks[d] || "") as MarkStatus;
                      const date = new Date(d + "T00:00:00");
                      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                      const busy = savingCell === `${row.staffId}:${d}`;
                      const dimmed = highlight !== null && status !== highlight;
                      return (
                        <td
                          key={d}
                          className={`p-0.5 text-center ${isWeekend ? "bg-[var(--surface-subtle)]" : ""}`}
                        >
                          <button
                            type="button"
                            title={`${row.name} — ${d}: ${STATUS_META[status].label}. Bấm để đổi trạng thái.`}
                            aria-label={`${row.name} ngày ${d}: ${STATUS_META[status].label}`}
                            disabled={busy}
                            onClick={() => cycleCell(row.staffId, d)}
                            className={`tnum inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[11px] font-semibold transition-all duration-150 ease-[var(--ease-snap)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] active:scale-90 disabled:opacity-50 ${dimmed ? "opacity-25" : ""}`}
                            style={{ background: STATUS_META[status].bg, color: STATUS_META[status].ink }}
                          >
                            {STATUS_META[status].short}
                          </button>
                        </td>
                      );
                    })}
                    <td className="sticky right-[120px] z-20 min-w-[84px] border-l border-[var(--hairline)] bg-[var(--surface-sheet)] px-3 py-3 text-right shadow-[-4px_0_12px_-6px_rgba(0,0,0,0.08)] group-hover:bg-[var(--surface-hover)]">
                      <span className="tnum block text-[15px] font-semibold text-[var(--ink-primary)]">
                        {s.taught}
                      </span>
                      <span className="tnum block text-xs font-normal text-[var(--ink-muted)]">
                        P {s.counts.excused} · K {s.counts.unexcused}
                      </span>
                    </td>
                    <td className="sticky right-0 z-20 w-[120px] min-w-[120px] bg-[var(--surface-sheet)] px-3 py-3 text-right group-hover:bg-[var(--surface-hover)]">
                      <span className="tnum whitespace-nowrap text-[15px] font-medium text-[var(--ink-primary)]">
                        {s.estimated != null ? formatVND(s.estimated) : "—"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </HorizontalScrollBoard>
        </div>
      )}

      <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        “Tổng công” = đi dạy + dạy online + dạy bù. Lương tạm tính = số buổi đã dạy ×
        lương/buổi trong hồ sơ nhân sự (chưa trừ nghỉ, chưa tính lương giáo viên
        phụ/trợ giảng theo từng lớp — đối soát chính thức xem ở mục Đối soát lớp
        liên kết).
      </p>
    </div>
  );
}
