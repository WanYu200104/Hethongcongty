"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, toast } from "@/components/ui";
import { TopBarActions } from "@/components/TopBarActions";
import { InfoTip } from "@/components/primitives";
import GlassSegmentedControl from "@/components/ui/GlassSegmentedControl";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import StatusBubble from "@/components/ui/StatusBubble";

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

/* XUNG ĐỘT TRẠNG THÁI "LATE" — ĐÃ GIẢI QUYẾT KHÔNG ĐỔI API: POST
   /api/attendance chỉ chấp nhận ATTENDANCE_STATUSES =
   ["present","excused","unexcused","online"] (xem web/src/lib/constants.ts)
   và trả 400 với mọi trạng thái khác — backend không có trạng thái late,
   nên trang này KHÔNG có lựa chọn đó.
   Bốn trạng thái có thật được chấm trong cùng một control:
   Có mặt (1) · Vắng có phép (2) · Vắng không phép (3) · Online (phụ).
   (Ghi chú: bảng student_attendance cũng không có cột ghi chú, nên trang
   này không có ô "Ghi chú" — không giả vờ lưu thứ backend không nhận.) */
const SEGMENTS: { id: MarkStatus; label: string; key: string }[] = [
  { id: "present", label: "Có mặt", key: "1" },
  { id: "excused", label: "Vắng có phép", key: "2" },
  { id: "unexcused", label: "Vắng không phép", key: "3" },
  { id: "online", label: "Online", key: "" },
];

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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

const stepBtn =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[16px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]";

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

function RowSkeleton() {
  return (
    <div className="soft-panel divide-y divide-[var(--hairline)]" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex min-h-[62px] items-center justify-between gap-3 px-6 py-4">
          <div className="skeleton h-[18px] w-[180px]" />
          <div className="skeleton h-10 w-[340px] max-w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

function DesignedEmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint: string;
  action: React.ReactNode;
}) {
  return (
    <div className="soft-panel flex flex-col items-center justify-center p-14 text-center">
      <h2 className="text-[18px] font-semibold text-[var(--ink-primary)]">{title}</h2>
      <p className="mt-2 max-w-md text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">{hint}</p>
      <div className="mt-5">{action}</div>
    </div>
  );
}

const secondaryPillBtn =
  "glass-bubble flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]";

export default function AttendancePage() {
  const [date, setDate] = useState(todayISO());
  const [classId, setClassId] = useState<number | null>(null);
  const [marks, setMarks] = useState<Record<number, MarkStatus>>({});
  const [activeEnrollment, setActiveEnrollment] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const {
    data: board,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["attendance-board", classId, date],
    queryFn: () =>
      apiFetch<BoardData>(
        `/api/attendance/board?date=${date}${classId ? `&classId=${classId}` : ""}`,
      ),
    placeholderData: keepPreviousData,
  });

  /* Bảng mới về (đổi ngày/lớp, hoặc sau khi lưu) thì xóa các chấm chưa lưu. */
  useEffect(() => {
    setMarks({});
  }, [board]);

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
  const allMarked = students.length > 0 && students.every((s) => marks[s.enrollmentId]);
  const dirty = markedCount > 0;
  const visibleSessions = sessions.filter((s) => !s.isCancelled);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ saved: number }>("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          classId: selectedSession!.classId,
          date,
          marks: Object.entries(marks).map(([enrollmentId, status]) => ({
            enrollmentId: Number(enrollmentId),
            status,
          })),
        }),
      }),
    onSuccess: () => {
      toast("Đã lưu điểm danh.", "success");
      void queryClient.invalidateQueries({ queryKey: ["attendance-board"] });
    },
    onError: (e) => {
      toast(e instanceof Error ? e.message : "Không lưu được điểm danh", "error");
    },
  });

  const saving = saveMutation.isPending;
  const canSave = !!selectedSession && !isHoliday && allMarked && !saving;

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

  return (
    <div className="space-y-6">
      <TopBarActions>
        <div className="flex items-center gap-2">
          <GlassFilterPill
            label="Buổi học"
            value={classId ? String(classId) : "0"}
            options={[
              { value: "0", label: "Buổi tiếp theo trong ngày" },
              ...visibleSessions.map((s) => ({
                value: String(s.classId),
                label: `${s.className} · ${s.startTime}–${s.endTime}${s.isHoliday ? " · Nghỉ lễ" : s.done ? " · Đã điểm danh" : ""}`,
              })),
            ]}
            onChange={(v) => setClassId(v === null || v === "0" ? null : Number(v))}
          />
          <div className="glass-bubble flex h-10 items-center gap-0.5 rounded-full px-1.5">
            <button type="button" aria-label="Ngày trước" onClick={() => setDate(shiftDate(date, -1))} className={stepBtn}>
              <Chevron direction="left" />
            </button>
            <button
              type="button"
              onClick={() => setDate(todayISO())}
              title="Về hôm nay"
              className="tnum flex h-8 min-w-[8rem] items-center justify-center rounded-full px-2 text-[13.5px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              {stepperLabel(date)}
            </button>
            <button type="button" aria-label="Ngày sau" onClick={() => setDate(shiftDate(date, 1))} className={stepBtn}>
              <Chevron direction="right" />
            </button>
          </div>
          {selectedSession && students.length > 0 && (
            <StatusBubble tone={allMarked ? "green" : "slate"}>
              <span className="tnum">
                {markedCount > 0
                  ? `${presentCount}/${students.length} có mặt · đã chấm ${markedCount}/${students.length}`
                  : `${students.length} học sinh`}
              </span>
            </StatusBubble>
          )}
        </div>
      </TopBarActions>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.025em] text-[var(--ink-primary)]">
          Điểm danh học sinh
        </h1>
        <InfoTip>
          Chỉ liệt kê học sinh đang học trong khoảng ngày bắt đầu. Học sinh vắng vẫn tính tiền buổi đó —
          điểm danh chỉ ghi nhận, không làm giảm học phí.
        </InfoTip>
        {selectedSession && (
          <span className="glass-bubble tnum inline-flex items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)]">
            {selectedSession.className} · {selectedSession.startTime}–{selectedSession.endTime}
            {isHoliday
              ? " · Nghỉ lễ"
              : selectedSession.done
                ? ` · Đã điểm danh ${selectedSession.markedCount ?? 0}/${selectedSession.total ?? 0}`
                : students.length > 0
                  ? ` · ${presentCount}/${students.length} học sinh`
                  : ""}
          </span>
        )}
      </div>

      {isError && (
        <p className="text-sm text-[var(--danger)]">
          {error instanceof Error ? error.message : "Không tải được bảng điểm danh"}
        </p>
      )}

      {sessions.some((s) => s.isCancelled) && (
        <p className="text-xs text-[var(--ink-muted)]">Buổi đã hủy không hiện trong danh sách chọn buổi.</p>
      )}

      {isLoading && !board ? (
        <RowSkeleton />
      ) : !selectedSession ? (
        <DesignedEmptyState
          title="Không có buổi học nào trong ngày này"
          hint="Ngày này không có buổi học nào được xếp lịch. Thử chọn một ngày khác hoặc xem danh sách lớp để kiểm tra lịch học."
          action={
            <Link href="/classes" className={secondaryPillBtn}>
              Xem danh sách lớp
            </Link>
          }
        />
      ) : isHoliday ? (
        <p className="soft-panel p-4 text-sm text-[var(--ink-secondary)]">
          Buổi này nghỉ lễ — không cho chấm điểm danh.
        </p>
      ) : students.length === 0 ? (
        isLoading ? (
          <RowSkeleton />
        ) : (
          <DesignedEmptyState
            title="Chưa có học sinh trong buổi học này"
            hint="Buổi học này chưa có học sinh đang học trong khoảng ngày bắt đầu."
            action={
              <button
                type="button"
                className={secondaryPillBtn}
                onClick={() => {
                  setClassId(null);
                  setDate(todayISO());
                }}
              >
                Chọn buổi học khác
              </button>
            }
          />
        )
      ) : (
        <>
          <ul className="soft-panel divide-y divide-[var(--hairline)] overflow-hidden">
            {students.map((s) => {
              const mark = marks[s.enrollmentId];
              return (
                <li
                  key={s.enrollmentId}
                  tabIndex={0}
                  onFocus={() => setActiveEnrollment(s.enrollmentId)}
                  onClick={() => setActiveEnrollment(s.enrollmentId)}
                  className="flex min-h-[62px] flex-wrap items-center justify-between gap-3 px-6 py-3 focus-visible:outline-none"
                >
                  <Link
                    className="min-w-0 text-[15px] font-medium text-[var(--ink-primary)] hover:underline"
                    href={`/students/${s.studentId}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {s.name}
                  </Link>
                  <GlassSegmentedControl
                    items={SEGMENTS.map((seg) => ({ id: seg.id, label: seg.label }))}
                    value={mark ?? ""}
                    onChange={(id) => setMark(s.enrollmentId, id as MarkStatus)}
                  />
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
            <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2">
              <div className="glass-bubble flex items-center gap-3 rounded-full px-4 py-2.5">
                <p className="tnum whitespace-nowrap text-[13.5px] text-[var(--ink-secondary)]">
                  Có {markedCount} thay đổi chưa lưu
                  {!allMarked && ` — cần chấm đủ ${students.length} học sinh`}
                </p>
                <button
                  type="button"
                  onClick={() => setMarks({})}
                  className="rounded-full px-3 py-2 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="glossy-espresso rounded-full px-4 py-2 text-[13.5px] font-semibold text-white transition-opacity duration-150 ease-[var(--ease-snap)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50"
                  disabled={!canSave}
                  onClick={() => saveMutation.mutate()}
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
