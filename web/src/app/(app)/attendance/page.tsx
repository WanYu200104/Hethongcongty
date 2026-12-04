"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Select } from "@/components/ui";
import {
  FilterBar,
  PageHeader,
  TableSkeleton,
} from "@/components/primitives";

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

/* Ba trạng thái chấm chính (phím 1/2/3). "Online" là trạng thái thứ tư của API,
   giữ lại dưới dạng lựa chọn phụ yên lặng — không có trạng thái "Muộn" trong API. */
const SEGMENTS: { id: MarkStatus; label: string; key: string }[] = [
  { id: "present", label: "Có mặt", key: "1" },
  { id: "excused", label: "Vắng có phép", key: "2" },
  { id: "unexcused", label: "Vắng không phép", key: "3" },
];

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

const WD_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
function stepperLabel(iso: string): string {
  const [y, m, d] = iso.split("-");
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  if (iso === todayISO()) return `Hôm nay, ${d}/${m}`;
  return `${WD_SHORT[dt.getDay()]}, ${d}/${m}`;
}

function shiftDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      {direction === "left" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
    </svg>
  );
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
  const [activeEnrollment, setActiveEnrollment] = useState<number | null>(null);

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
  const presentCount = students.filter((s) => marks[s.enrollmentId] === "present").length;

  function setMark(enrollmentId: number, status: MarkStatus) {
    setMarks((prev) => ({ ...prev, [enrollmentId]: status }));
    setActiveEnrollment(enrollmentId);
  }

  /* Phím 1/2/3 chấm cho dòng đang focus (hoặc dòng vừa chấm gần nhất). */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "1" && e.key !== "2" && e.key !== "3") return;
      if (activeEnrollment == null) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      const seg = SEGMENTS[Number(e.key) - 1];
      if (seg) setMark(activeEnrollment, seg.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEnrollment]);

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
  const dirty = markedCount > 0;
  const canSave = !!selectedSession && !isHoliday && allMarked && !saving;
  const visibleSessions = sessions.filter((s) => !s.isCancelled);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Điểm danh học sinh"
        info={
          <span className="whitespace-nowrap text-[13px] tabular-nums text-[var(--ink-muted)]">
            {fmtDate(date)}
          </span>
        }
      />
      <p className="text-[13.5px] text-[var(--ink-muted)]">
        Chỉ liệt kê học sinh đang học trong khoảng ngày bắt đầu. Học sinh vắng
        vẫn tính tiền buổi đó — điểm danh chỉ ghi nhận, không làm giảm học phí.
      </p>

      <FilterBar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Select
            value={selectedSession?.classId ?? 0}
            options={[
              { value: 0, label: "Buổi tiếp theo trong ngày" },
              ...visibleSessions.map((s) => ({
                value: s.classId,
                label: `${s.className} · ${s.startTime}–${s.endTime}${s.isHoliday ? " · Nghỉ lễ" : s.done ? " · Đã điểm danh" : ""}`,
              })),
            ]}
            onChange={(v) => setClassId(Number(v) === 0 ? null : Number(v))}
            ariaLabel="Chọn buổi học"
            className="w-72 max-w-full"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Ngày trước"
              onClick={() => setDate(shiftDate(date, -1))}
              className="flex h-10 w-10 items-center justify-center rounded-md text-[var(--ink-secondary)] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              <Chevron direction="left" />
            </button>
            <button
              type="button"
              onClick={() => setDate(todayISO())}
              title="Về hôm nay"
              className="min-w-[8rem] rounded-md px-2 py-2.5 text-center text-[14px] font-medium tabular-nums text-[var(--ink-primary)] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              {stepperLabel(date)}
            </button>
            <button
              type="button"
              aria-label="Ngày sau"
              onClick={() => setDate(shiftDate(date, 1))}
              className="flex h-10 w-10 items-center justify-center rounded-md text-[var(--ink-secondary)] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              <Chevron direction="right" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {selectedSession && students.length > 0 && (
            <span className="whitespace-nowrap text-[13px] tabular-nums text-[var(--ink-muted)]">
              {markedCount > 0
                ? `${presentCount}/${students.length} có mặt · đã chấm ${markedCount}/${students.length}`
                : `${students.length} học sinh`}
            </span>
          )}
          <button
            type="button"
            className={dirty ? "btn-primary" : "btn-ghost"}
            disabled={!canSave}
            onClick={save}
          >
            {saving ? "Đang lưu…" : "Lưu điểm danh"}
          </button>
        </div>
      </FilterBar>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      {savedMsg && <p className="text-sm text-[var(--ink-secondary)]">{savedMsg}</p>}

      {selectedSession && (
        <p className="text-[13px] text-[var(--ink-muted)]">
          {selectedSession.className} ·{" "}
          <span className="tabular-nums">
            {selectedSession.startTime}–{selectedSession.endTime}
          </span>
          {isHoliday
            ? " · Nghỉ lễ — không cần điểm danh."
            : selectedSession.done
              ? ` · Đã điểm danh ${selectedSession.markedCount ?? 0}/${selectedSession.total ?? 0}`
              : ` · Cần điểm danh ${selectedSession.markedCount ?? 0}/${selectedSession.total ?? 0}`}
        </p>
      )}
      {sessions.some((s) => s.isCancelled) && (
        <p className="text-xs text-[var(--ink-muted)]">Buổi đã hủy không hiện trong danh sách chọn buổi.</p>
      )}

      {loading && !board ? (
        <TableSkeleton columns={[{ width: "w-1/3" }, { width: "w-2/3" }]} rows={8} />
      ) : !selectedSession ? (
        <p className="text-sm text-[var(--ink-muted)]">Không có buổi học nào trong ngày này.</p>
      ) : isHoliday ? (
        <p className="rounded-lg border border-[var(--border-default)] p-3 text-sm text-[var(--ink-secondary)]">
          Buổi này nghỉ lễ — không cho chấm điểm danh.
        </p>
      ) : students.length === 0 ? (
        loading ? (
          <TableSkeleton columns={[{ width: "w-1/3" }, { width: "w-2/3" }]} rows={8} />
        ) : (
          <p className="text-sm text-[var(--ink-muted)]">
            Không có học sinh đang học trong buổi này.
          </p>
        )
      ) : (
        <>
          <ul className="card divide-y divide-[var(--border-subtle)] overflow-hidden">
            {students.map((s) => {
              const mark = marks[s.enrollmentId];
              return (
                <li
                  key={s.enrollmentId}
                  tabIndex={0}
                  onFocus={() => setActiveEnrollment(s.enrollmentId)}
                  onClick={() => setActiveEnrollment(s.enrollmentId)}
                  className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 px-6 py-4 focus-visible:outline-none"
                >
                  <Link
                    className="min-w-0 text-[15px] font-medium text-[var(--ink-primary)] hover:underline"
                    href={`/students/${s.studentId}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {s.name}
                  </Link>
                  <span className="flex flex-wrap items-center gap-2">
                    <span
                      role="group"
                      aria-label={`Điểm danh ${s.name}`}
                      className="inline-flex overflow-hidden rounded-lg border border-[var(--border-default)]"
                    >
                      {SEGMENTS.map((seg) => {
                        const active = mark === seg.id;
                        const danger = seg.id === "unexcused";
                        return (
                          <button
                            key={seg.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setMark(s.enrollmentId, seg.id)}
                            className={`px-4 py-2.5 text-[14px] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
                              active
                                ? danger
                                  ? "bg-[var(--danger)] font-medium text-white"
                                  : "bg-[var(--accent)] font-medium text-white"
                                : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                            }`}
                          >
                            {seg.label}
                            <span className="ml-1.5 text-[11px] opacity-60">{seg.key}</span>
                          </button>
                        );
                      })}
                    </span>
                    <button
                      type="button"
                      aria-pressed={mark === "online"}
                      onClick={() => setMark(s.enrollmentId, "online")}
                      className={`px-3 py-2.5 text-[14px] transition-all duration-150 ease-[cubic-bezier(0.2,0,0,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] ${
                        mark === "online"
                          ? "font-medium text-[var(--ink-primary)] underline"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      Online
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!allMarked && (
              <span className="text-xs text-[var(--ink-muted)]">
                Cần chấm đủ {students.length} học sinh mới lưu được.
              </span>
            )}
            <span className="text-xs text-[var(--ink-muted)]">
              Giáo viên / trợ giảng chỉ thấy các lớp của mình. Phím 1/2/3 chấm nhanh cho dòng đang chọn.
            </span>
          </div>
          {dirty && (
            <div className="sticky bottom-4 z-20">
              <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <p className="text-[13.5px] tabular-nums text-[var(--ink-secondary)]">
                  Đã chấm {markedCount}/{students.length} học sinh
                  {!allMarked && " — cần chấm đủ mới lưu được"}
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!canSave}
                  onClick={save}
                >
                  {saving ? "Đang lưu…" : "Lưu điểm danh"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
