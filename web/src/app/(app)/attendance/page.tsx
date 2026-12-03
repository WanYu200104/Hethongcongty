"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const dynamic = "force-dynamic";

type MarkStatus = "present" | "excused" | "unexcused" | "online";

interface DaySession {
  classId: number;
  className: string;
  startTime: string;
  endTime: string;
  isHoliday?: boolean;
  isCancelled?: boolean;
  done?: boolean;
  markedCount?: number;
  total?: number;
}

interface BoardStudent {
  enrollmentId: number;
  studentId: number;
  name: string;
  status: string;
}

interface BoardData {
  date: string;
  daySessions: DaySession[];
  students: BoardStudent[];
}

const MARK_LABELS: Record<MarkStatus, string> = {
  present: "Có mặt",
  excused: "Vắng có phép",
  unexcused: "Vắng không phép",
  online: "Online",
};

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  const weekday = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][dt.getDay()];
  return `${weekday}, ${d}/${m}/${y}`;
}

function shiftDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export default function AttendancePage() {
  const [date, setDate] = useState(todayISO());
  const [classId, setClassId] = useState<number | null>(null);
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [marks, setMarks] = useState<Record<number, MarkStatus>>({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const load = useCallback(async (d: string, c: number | null) => {
    setLoading(true);
    setError("");
    setSavedMsg("");
    try {
      const url = `/api/attendance/board?date=${d}${c ? `&classId=${c}` : ""}`;
      const res = await fetch(url, { credentials: "include" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không tải được bảng điểm danh");
      const data: BoardData = json.data;
      setBoard(data);
      setMarks({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được bảng điểm danh");
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(date, classId);
  }, [date, classId, load]);

  // Tự chọn buổi chưa xong đầu tiên trong ngày khi chưa chọn lớp thủ công.
  const sessions = board?.daySessions ?? [];
  const autoSession = useMemo(() => {
    if (classId) return null;
    return sessions.find((s) => !s.done && !s.isHoliday && !s.isCancelled) ?? sessions[0] ?? null;
  }, [sessions, classId]);

  const selectedSession =
    sessions.find((s) => s.classId === classId) ?? autoSession ?? null;

  const isHoliday = !!selectedSession?.isHoliday;
  const students = board?.students ?? [];
  const markedCount = Object.keys(marks).length;

  function pickSession(s: DaySession) {
    setClassId(s.classId);
  }

  function setMark(enrollmentId: number, status: MarkStatus) {
    setMarks((prev) => ({ ...prev, [enrollmentId]: status }));
  }

  async function save() {
    if (!selectedSession) return;
    if (isHoliday) return;
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classId: selectedSession.classId,
          date,
          marks: Object.entries(marks).map(([enrollmentId, status]) => ({
            enrollmentId: Number(enrollmentId),
            status,
          })),
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không lưu được điểm danh");
      setSavedMsg("Đã lưu điểm danh.");
      // Refetch để cập nhật cờ done (X/Y) và danh sách buổi.
      await load(date, classId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được điểm danh");
    } finally {
      setSaving(false);
    }
  }

  const allMarked = students.length > 0 && students.every((s) => marks[s.enrollmentId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Điểm danh học sinh</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Chỉ liệt kê học sinh đang học trong khoảng ngày bắt đầu. Học sinh vắng
            vẫn tính tiền buổi đó — điểm danh chỉ ghi nhận, không làm giảm học phí.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost" onClick={() => setDate(shiftDate(date, -1))}>
            ← Hôm qua
          </button>
          <input
            type="date"
            className="input w-auto"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <button type="button" className="btn-ghost" onClick={() => setDate(shiftDate(date, 1))}>
            Hôm sau →
          </button>
          <button type="button" className="btn-ghost" onClick={() => setDate(todayISO())}>
            Hôm nay
          </button>
        </div>
      </div>

      <p className="text-sm font-medium">{fmtDate(date)}</p>

      {error && (
        <div className="card border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="card border-green-300 bg-green-50 p-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300">
          {savedMsg}
        </div>
      )}

      {/* Thẻ buổi trong ngày */}
      <div>
        <h2 className="label">Buổi học trong ngày</h2>
        {loading && <p className="text-sm text-stone-500">Đang tải…</p>}
        {!loading && sessions.length === 0 && (
          <p className="text-sm text-stone-500">Không có buổi học nào trong ngày này.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sessions
            .filter((s) => !s.isCancelled)
            .map((s) => {
              const active = selectedSession?.classId === s.classId;
              return (
                <button
                  key={s.classId}
                  type="button"
                  onClick={() => pickSession(s)}
                  className={`card p-4 text-left ${
                    active ? "ring-2 ring-brand-600" : "hover:bg-brand-50 dark:hover:bg-brand-800/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{s.className}</p>
                      <p className="text-sm text-stone-500 dark:text-stone-400">
                        {s.startTime} – {s.endTime}
                      </p>
                    </div>
                    {s.isHoliday ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                        Nghỉ lễ
                      </span>
                    ) : s.done ? (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900 dark:text-green-200">
                        Đã điểm danh {s.markedCount ?? 0}/{s.total ?? 0}
                      </span>
                    ) : (
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-800 dark:bg-brand-800 dark:text-brand-100">
                        Cần điểm danh {s.markedCount ?? 0}/{s.total ?? 0}
                      </span>
                    )}
                  </div>
                  {s.isHoliday && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                      Buổi này nghỉ theo lịch ngày lễ — không cần điểm danh.
                    </p>
                  )}
                </button>
              );
            })}
        </div>
        {sessions.some((s) => s.isCancelled) && (
          <p className="mt-2 text-xs text-stone-500">
            Buổi đã hủy không hiện thẻ điểm danh.
          </p>
        )}
      </div>

      {/* Bảng chấm */}
      {selectedSession && (
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {selectedSession.className} — {selectedSession.startTime} – {selectedSession.endTime}
            </h2>
            <span className="text-sm text-stone-500">
              Đã chấm {markedCount}/{students.length}
            </span>
          </div>

          {isHoliday ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Buổi này nghỉ lễ — không cho chấm điểm danh.
            </p>
          ) : students.length === 0 ? (
            <p className="text-sm text-stone-500">
              {loading
                ? "Đang tải danh sách học sinh…"
                : "Không có học sinh đang học trong buổi này."}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="th">Học sinh</th>
                      {(Object.keys(MARK_LABELS) as MarkStatus[]).map((st) => (
                        <th key={st} className="th text-center">
                          {MARK_LABELS[st]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.enrollmentId}>
                        <td className="td font-medium">{s.name}</td>
                        {(Object.keys(MARK_LABELS) as MarkStatus[]).map((st) => (
                          <td key={st} className="td text-center">
                            <input
                              type="radio"
                              name={`mark-${s.enrollmentId}`}
                              checked={marks[s.enrollmentId] === st}
                              onChange={() => setMark(s.enrollmentId, st)}
                              className="h-4 w-4 accent-brand-700"
                              aria-label={`${MARK_LABELS[st]} — ${s.name}`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={saving || !allMarked}
                  onClick={save}
                >
                  {saving ? "Đang lưu…" : "Lưu điểm danh"}
                </button>
                {!allMarked && (
                  <span className="text-xs text-stone-500">
                    Cần chấm đủ {students.length} học sinh mới lưu được.
                  </span>
                )}
                <span className="text-xs text-stone-500">
                  Giáo viên / trợ giảng chỉ thấy các lớp của mình.
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
