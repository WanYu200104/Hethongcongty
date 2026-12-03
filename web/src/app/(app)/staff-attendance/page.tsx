"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, EmptyState, toast } from "@/components/ui";
import {
  formatVND,
  PageHeader,
  TableSkeleton,
  VietnameseMonthPicker,
  type MonthValue,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

/*
 * Lưu ý contract: POST /api/staff-attendance chỉ ghi {staffId, date, status}
 * mà không liệt kê tập giá trị status. Trang này dùng các giá trị sau
 * (đồng nhất với điểm danh học sinh, thêm "makeup" cho dạy bù):
 * present | online | makeup | excused | unexcused, rỗng = chưa xác nhận.
 * Nếu backend dùng tập giá trị khác, cần thống nhất lại tại đây.
 */
type MarkStatus = "" | "present" | "excused" | "unexcused" | "online" | "makeup";

const STATUS_META: Record<MarkStatus, { label: string; cell: string }> = {
  "": { label: "Chưa xác nhận", cell: "bg-[var(--bg-subtle)] text-[var(--ink-muted)]" },
  present: { label: "Đi dạy", cell: "bg-[#e6efe7] text-[#1d5c33] dark:bg-[#1e2b1f] dark:text-[#86c79a]" },
  online: { label: "Dạy online", cell: "bg-[#e8eef4] text-[#2c4a68] dark:bg-[#1d2630] dark:text-[#9db8d2]" },
  makeup: { label: "Dạy bù", cell: "bg-[#efe9f5] text-[#5b3f7d] dark:bg-[#262033] dark:text-[#c2aee0]" },
  excused: { label: "Nghỉ có phép", cell: "bg-[#f7eddc] text-[#8a5a12] dark:bg-[#2e2513] dark:text-[#e3c07e]" },
  unexcused: { label: "Nghỉ không phép", cell: "bg-[#f9e5e3] text-[#8f2a22] dark:bg-[#331a17] dark:text-[#efa89f]" },
};

const CYCLE: MarkStatus[] = ["", "present", "online", "makeup", "excused", "unexcused"];
const STATUS_SHORT: Record<MarkStatus, string> = {
  "": "–",
  present: "D",
  online: "O",
  makeup: "B",
  excused: "P",
  unexcused: "K",
};

type AttendanceRow = { staffId: number; name: string; marks: Record<string, string> };
type StaffLite = { id: number; name: string; salaryPerSession?: number | null };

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

export default function StaffAttendancePage() {
  const [monthValue, setMonthValue] = useState<MonthValue>(currentMonthValue());
  const month = monthKey(monthValue);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [salaries, setSalaries] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [savingCell, setSavingCell] = useState<string | null>(null);

  const days = useMemo(() => daysOfMonth(month), [month]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [att, staff] = await Promise.all([
        apiFetch<{ month: string; days: string[]; rows: AttendanceRow[] }>(
          `/api/staff-attendance?month=${month}`,
        ),
        apiFetch<StaffLite[]>("/api/staff"),
      ]);
      setRows(att.rows);
      const map: Record<number, number> = {};
      staff.forEach((s) => {
        if (s.salaryPerSession != null) map[s.id] = s.salaryPerSession;
      });
      setSalaries(map);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không tải được bảng chấm công", "error");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const cycleCell = async (staffId: number, date: string) => {
    const row = rows.find((r) => r.staffId === staffId);
    if (!row) return;
    const current = (row.marks[date] || "") as MarkStatus;
    const next = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
    const key = `${staffId}:${date}`;
    setSavingCell(key);
    // Cập nhật lạc quan, hoàn lại nếu lưu lỗi.
    setRows((prev) =>
      prev.map((r) =>
        r.staffId === staffId ? { ...r, marks: { ...r.marks, [date]: next } } : r,
      ),
    );
    try {
      await apiFetch("/api/staff-attendance", {
        method: "POST",
        body: JSON.stringify({ staffId, date, status: next }),
      });
    } catch (e) {
      setRows((prev) =>
        prev.map((r) =>
          r.staffId === staffId ? { ...r, marks: { ...r.marks, [date]: current } } : r,
        ),
      );
      toast(e instanceof Error ? e.message : "Không lưu được chấm công", "error");
    } finally {
      setSavingCell(null);
    }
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
    <div className="space-y-4">
      <PageHeader
        title="Chấm công nhân sự"
        actions={<VietnameseMonthPicker value={monthValue} onChange={setMonthValue} />}
      />

      <p className="text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
        Một bảng chấm công duy nhất cho giáo viên và trợ giảng. Bấm vào một ô để
        đổi trạng thái theo vòng: chưa xác nhận → đi dạy → dạy online → dạy bù →
        nghỉ có phép → nghỉ không phép.
      </p>

      <div className="flex flex-wrap gap-3 text-[13px] text-[var(--ink-secondary)]">
        {(Object.keys(STATUS_META) as MarkStatus[]).map((k) => (
          <span key={k || "empty"} className="flex items-center gap-1.5">
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold tabular-nums ${STATUS_META[k].cell}`}>
              {STATUS_SHORT[k]}
            </span>
            {STATUS_META[k].label}
          </span>
        ))}
      </div>

      {loading ? (
        <TableSkeleton columns={[{ width: "w-1/6" }, { width: "w-1/2" }, { width: "w-1/6" }, { width: "w-1/6" }]} rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu chấm công tháng này" hint="Thử chọn tháng khác." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-[15px] leading-[1.45] text-[var(--ink-primary)]">
            <thead>
              <tr className="border-b border-[var(--border-subtle)]">
                <th className="sticky left-0 z-10 min-w-44 bg-[var(--bg-panel)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink-muted)]">
                  Nhân sự
                </th>
                {days.map((d) => {
                  const date = new Date(d + "T00:00:00");
                  const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                  return (
                    <th
                      key={d}
                      className={`min-w-9 px-1 py-2 text-center text-xs font-medium tabular-nums text-[var(--ink-muted)] ${isWeekend ? "bg-[#FAF8F5] dark:bg-[#262015]" : ""}`}
                      title={d}
                    >
                      <span className="block text-[10px] font-normal">{WEEKDAYS[date.getDay()]}</span>
                      {date.getDate()}
                    </th>
                  );
                })}
                <th className="min-w-20 px-3 py-2.5 text-center text-xs font-medium text-[var(--ink-muted)]">Đã dạy</th>
                <th className="min-w-28 px-3 py-2.5 text-right text-xs font-medium text-[var(--ink-muted)]">Lương tạm tính</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const s = summary(row);
                return (
                  <tr key={row.staffId} className="group border-b border-[var(--border-subtle)] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-[var(--bg-subtle)]">
                    <td className="sticky left-0 z-10 bg-[var(--bg-panel)] px-3 py-3 font-medium group-hover:bg-[var(--bg-panel-hover)]">
                      {row.name}
                    </td>
                    {days.map((d) => {
                      const status = (row.marks[d] || "") as MarkStatus;
                      const date = new Date(d + "T00:00:00");
                      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                      const busy = savingCell === `${row.staffId}:${d}`;
                      return (
                        <td
                          key={d}
                          className={`p-0.5 text-center ${isWeekend ? "bg-[#FAF8F5] dark:bg-[#262015]" : ""}`}
                        >
                          <button
                            type="button"
                            title={`${row.name} — ${d}: ${STATUS_META[status].label}. Bấm để đổi trạng thái.`}
                            aria-label={`${row.name} ngày ${d}: ${STATUS_META[status].label}`}
                            disabled={busy}
                            onClick={() => cycleCell(row.staffId, d)}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded text-[11px] font-semibold tabular-nums transition-opacity duration-150 ease-[cubic-bezier(0.2,0,0,1)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50 ${STATUS_META[status].cell}`}
                          >
                            {STATUS_SHORT[status]}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 text-center font-medium tabular-nums">
                      {s.taught}
                      <span className="block text-xs font-normal tabular-nums text-[var(--ink-muted)]">
                        P {s.counts.excused} · K {s.counts.unexcused}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">
                      {s.estimated != null ? formatVND(s.estimated) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        “Đã dạy” = đi dạy + dạy online + dạy bù. Lương tạm tính = số buổi đã dạy ×
        lương/buổi trong hồ sơ nhân sự (chưa trừ nghỉ, chưa tính lương giáo viên
        phụ/trợ giảng theo từng lớp — đối soát chính thức xem ở mục Đối soát lớp
        liên kết).
      </p>
    </div>
  );
}
