"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, EmptyState, formatMoney, Spinner, toast } from "@/components/ui";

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
  "": { label: "Chưa xác nhận", cell: "bg-stone-100 text-stone-400 dark:bg-brand-800/60" },
  present: { label: "Đi dạy", cell: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200" },
  online: { label: "Dạy online", cell: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200" },
  makeup: { label: "Dạy bù", cell: "bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-200" },
  excused: { label: "Nghỉ có phép", cell: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200" },
  unexcused: { label: "Nghỉ không phép", cell: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" },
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

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function daysOfMonth(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export default function StaffAttendancePage() {
  const [month, setMonth] = useState(currentMonth());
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

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Quản lý chấm công</h1>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost px-3 py-2" onClick={() => shiftMonth(-1)}>
            ← Tháng trước
          </button>
          <input
            type="month"
            className="input w-44"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
          <button type="button" className="btn-ghost px-3 py-2" onClick={() => shiftMonth(1)}>
            Tháng sau →
          </button>
        </div>
      </div>

      <p className="mb-4 text-sm text-stone-500 dark:text-stone-400">
        Một bảng chấm công duy nhất cho giáo viên và trợ giảng. Bấm vào một ô để
        đổi trạng thái theo vòng: chưa xác nhận → đi dạy → dạy online → dạy bù →
        nghỉ có phép → nghỉ không phép.
      </p>

      <div className="mb-4 flex flex-wrap gap-3 text-xs">
        {(Object.keys(STATUS_META) as MarkStatus[]).map((k) => (
          <span key={k || "empty"} className="flex items-center gap-1.5">
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-semibold ${STATUS_META[k].cell}`}>
              {STATUS_SHORT[k]}
            </span>
            {STATUS_META[k].label}
          </span>
        ))}
      </div>

      {loading ? (
        <Spinner label="Đang tải bảng chấm công..." />
      ) : rows.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu chấm công tháng này" hint="Thử chọn tháng khác." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className="th sticky left-0 z-10 min-w-44 bg-white dark:bg-brand-900">Họ tên</th>
                {days.map((d) => {
                  const date = new Date(d + "T00:00:00");
                  const isSunday = date.getDay() === 0;
                  return (
                    <th
                      key={d}
                      className={`th min-w-9 px-1 py-2 text-center ${isSunday ? "bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-300" : ""}`}
                      title={d}
                    >
                      <span className="block text-[10px] font-normal">{WEEKDAYS[date.getDay()]}</span>
                      {date.getDate()}
                    </th>
                  );
                })}
                <th className="th min-w-20 text-center">Đã dạy</th>
                <th className="th min-w-28 text-right">Lương tạm tính</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const s = summary(row);
                return (
                  <tr key={row.staffId} className="hover:bg-brand-50 dark:hover:bg-brand-800/40">
                    <td className="td sticky left-0 z-10 bg-white font-medium dark:bg-brand-900">
                      {row.name}
                    </td>
                    {days.map((d) => {
                      const status = (row.marks[d] || "") as MarkStatus;
                      const date = new Date(d + "T00:00:00");
                      const isSunday = date.getDay() === 0;
                      const busy = savingCell === `${row.staffId}:${d}`;
                      return (
                        <td
                          key={d}
                          className={`border-b border-brand-100 p-0.5 text-center dark:border-brand-800/60 ${isSunday ? "bg-red-50/50 dark:bg-red-950/20" : ""}`}
                        >
                          <button
                            type="button"
                            title={`${row.name} — ${d}: ${STATUS_META[status].label}. Bấm để đổi trạng thái.`}
                            aria-label={`${row.name} ngày ${d}: ${STATUS_META[status].label}`}
                            disabled={busy}
                            onClick={() => cycleCell(row.staffId, d)}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded text-[11px] font-semibold transition-opacity hover:opacity-80 disabled:opacity-50 ${STATUS_META[status].cell}`}
                          >
                            {STATUS_SHORT[status]}
                          </button>
                        </td>
                      );
                    })}
                    <td className="td text-center font-medium">
                      {s.taught}
                      <span className="block text-[11px] font-normal text-stone-500">
                        P {s.counts.excused} · K {s.counts.unexcused}
                      </span>
                    </td>
                    <td className="td text-right font-medium">
                      {s.estimated != null ? formatMoney(s.estimated) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
        “Đã dạy” = đi dạy + dạy online + dạy bù. Lương tạm tính = số buổi đã dạy ×
        lương/buổi trong hồ sơ nhân sự (chưa trừ nghỉ, chưa tính lương giáo viên
        phụ/trợ giảng theo từng lớp — đối soát chính thức xem ở mục Đối soát lớp
        liên kết).
      </p>
    </div>
  );
}
