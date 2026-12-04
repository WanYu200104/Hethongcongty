"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, Select } from "@/components/ui";
import { DataTable, THead, TR, TH, TD } from "@/components/primitives";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

export const dynamic = "force-dynamic";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function shiftDate(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

type DaySession = {
  classId: number; className: string; startTime: string; endTime: string; teacherName: string;
  online: boolean; cancelledByHoliday: boolean; isCancelled: boolean; isMakeup: boolean; isExtra: boolean;
  studentCount: number; markedCount: number; done: boolean;
};
type SessionInfo = { startTime: string; endTime: string; teacherName: string; online: boolean; cancelledByHoliday: boolean; isMakeup: boolean; isExtra: boolean };
type BoardStudent = { enrollmentId: number; studentId: number; studentName: string; studentCode: string; status: string; note: string };
type Board = {
  date: string;
  classes: { id: number; name: string }[];
  daySessions: DaySession[];
  sessions: SessionInfo[];
  students: BoardStudent[];
  scoped: boolean;
};

const MARK_BUTTONS = [
  { value: "present", label: "Có mặt" },
  { value: "online", label: "Học online" },
  { value: "excused", label: "Vắng có phép" },
  { value: "unexcused", label: "Vắng không phép" },
] as const;

export default function AttendancePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayStr());
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [marks, setMarks] = useState<Record<number, string>>({});
  const [saveMsg, setSaveMsg] = useState("");
  const autoDateRef = useRef("");
  const marksKeyRef = useRef("");

  const boardQ = useQuery({
    queryKey: ["attendance-board", date, selectedClassId ?? ""],
    queryFn: () =>
      apiFetch<Board>(
        `/api/attendance/board?date=${date}${selectedClassId ? `&classId=${selectedClassId}` : ""}`,
      ),
    placeholderData: keepPreviousData,
  });
  const board = boardQ.data;

  // Buổi bị hủy bằng ngoại lệ không nằm trong danh sách buổi của ngày (hệ gốc).
  const daySessions = useMemo(() => (board?.daySessions ?? []).filter((s) => !s.isCancelled), [board]);

  // Tự chọn buổi đầu tiên chưa điểm danh xong (không phải ngày lễ), rồi buổi
  // đầu tiên không phải ngày lễ, rồi buổi đầu tiên, rồi lớp đầu tiên — chỉ
  // áp dụng khi đổi ngày, không ghi đè lựa chọn tay của người dùng.
  useEffect(() => {
    if (!board || autoDateRef.current === date) return;
    autoDateRef.current = date;
    const pick =
      daySessions.find((s) => !s.cancelledByHoliday && !s.done) ??
      daySessions.find((s) => !s.cancelledByHoliday) ??
      daySessions[0];
    setSelectedClassId(pick?.classId ?? board.classes[0]?.id ?? null);
  }, [board, date, daySessions]);

  // Nạp dấu điểm danh đã lưu từ máy chủ khi đổi lớp/ngày.
  const marksKey = `${date}:${selectedClassId ?? ""}`;
  useEffect(() => {
    if (!board || marksKeyRef.current === marksKey) return;
    marksKeyRef.current = marksKey;
    const next: Record<number, string> = {};
    for (const s of board.students) next[s.enrollmentId] = s.status ?? "";
    setMarks(next);
  }, [board, marksKey]);

  const sessionInfo = board?.sessions ?? [];
  const students = board?.students ?? [];
  const counts = useMemo(() => {
    const c = { present: 0, online: 0, excused: 0, unexcused: 0, none: 0 };
    for (const s of students) {
      const v = marks[s.enrollmentId] ?? "";
      if (v === "present") c.present++;
      else if (v === "online") c.online++;
      else if (v === "excused") c.excused++;
      else if (v === "unexcused") c.unexcused++;
      else c.none++;
    }
    return c;
  }, [students, marks]);

  const saveMut = useMutation({
    mutationFn: () =>
      apiFetch<{ saved: number; skipped: { enrollmentId: number; reason: string }[] }>("/api/attendance", {
        method: "POST",
        body: JSON.stringify({
          date,
          classId: selectedClassId,
          marks: students.map((s) => ({ enrollmentId: s.enrollmentId, status: marks[s.enrollmentId] ?? "" })),
        }),
      }),
    onSuccess: async (r) => {
      const skipped = r.skipped ?? [];
      if (skipped.length > 0) {
        setSaveMsg(
          `Đã lưu điểm danh ngày ${fmtDate(date)}. ${skipped.length} dấu không được ghi: ${skipped
            .map((x) => x.reason)
            .join("; ")}`,
        );
      } else {
        setSaveMsg(`Đã lưu điểm danh ngày ${fmtDate(date)}.`);
      }
      await queryClient.invalidateQueries({ queryKey: ["attendance-board"] });
    },
    onError: (e) => setSaveMsg(e instanceof Error ? e.message : "Không lưu được điểm danh"),
  });

  const isToday = date === todayStr();
  const selectedClassName = board?.classes.find((c) => c.id === selectedClassId)?.name ?? "";
  const isHoliday = sessionInfo.some((s) => s.cancelledByHoliday) && sessionInfo.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-[var(--ink-primary)]">Điểm danh học sinh</h1>
        {board?.scoped && (
          <p className="text-sm text-[var(--ink-muted)]">Chỉ hiện các lớp bạn dạy / trợ giảng.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost px-3" onClick={() => setDate(shiftDate(date, -1))}>
          ‹ Ngày trước
        </button>
        {!isToday && (
          <button type="button" className="btn-ghost px-3" onClick={() => setDate(todayStr())}>
            Hôm nay
          </button>
        )}
        <VietnameseDatePicker
          value={date}
          onChange={(v) => {
            if (v) setDate(v);
          }}
          ariaLabel="Ngày điểm danh"
          className="w-40"
        />
        <button type="button" className="btn-ghost px-3" onClick={() => setDate(shiftDate(date, 1))}>
          Ngày sau ›
        </button>
      </div>

      {boardQ.isPending ? (
        <p className="text-sm text-[var(--ink-muted)]">Đang tải buổi học ngày {fmtDate(date)}…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {daySessions.map((s) => (
              <button
                key={s.classId}
                type="button"
                onClick={() => setSelectedClassId(s.classId)}
                className={`rounded-[16px] border p-4 text-left ${
                  selectedClassId === s.classId
                    ? "border-[var(--accent-soft-ink)] bg-[var(--accent-soft-ink)]/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                }`}
              >
                <p className="text-sm tabular-nums text-[var(--ink-muted)]">
                  {s.startTime}–{s.endTime}
                </p>
                <p className="font-semibold text-[var(--ink-primary)]">{s.className}</p>
                <p className="text-sm text-[var(--ink-muted)]">
                  {s.teacherName || "—"} · {s.studentCount} học sinh
                  {s.online ? " · Online" : ""}
                  {s.isMakeup ? " · Học bù" : ""}
                  {s.isExtra ? " · Buổi thêm" : ""}
                </p>
                <p className="mt-1 text-sm font-medium">
                  {s.cancelledByHoliday ? (
                    <span className="text-[var(--ink-muted)]">Nghỉ lễ</span>
                  ) : s.done ? (
                    <span className="text-emerald-700">Đã điểm danh</span>
                  ) : s.markedCount > 0 ? (
                    <span className="text-[var(--accent-soft-ink)]">
                      Đã điểm danh {s.markedCount}/{s.studentCount}
                    </span>
                  ) : (
                    <span className="text-[var(--danger)]">Chưa điểm danh</span>
                  )}
                </p>
              </button>
            ))}
          </div>
          {daySessions.length === 0 && (
            <p className="text-sm text-[var(--ink-muted)]">Ngày {fmtDate(date)} không có buổi học nào.</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-[var(--ink-muted)]">Hoặc chọn lớp khác</label>
            <Select
              value={selectedClassId ?? 0}
              options={[
                { value: 0, label: "— Chọn lớp —" },
                ...(board?.classes ?? []).map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(v) => setSelectedClassId(Number(v) || null)}
              ariaLabel="Chọn lớp khác để điểm danh"
              className="w-64"
            />
          </div>

          {selectedClassId != null && (
            <div className="card p-4">
              <h2 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                {selectedClassName} — {fmtDate(date)}
              </h2>
              {sessionInfo.length === 0 ? (
                <p className="mt-2 rounded-[12px] bg-[#C79A3B]/10 p-3 text-sm text-[var(--ink-primary)]">
                  Ngày {fmtDate(date)} lớp này không có buổi học theo lịch cố định. Hãy chọn đúng ngày có buổi học để
                  điểm danh.
                </p>
              ) : (
                <>
                  {sessionInfo.map((s, i) => (
                    <p key={i} className="mt-1 text-sm text-[var(--ink-muted)]">
                      {s.startTime}–{s.endTime} · Giáo viên: {s.teacherName || "—"}
                      {s.online ? " · Học online" : ""}
                      {s.isMakeup ? " · Học bù" : ""}
                      {s.isExtra ? " · Buổi thêm" : ""}
                    </p>
                  ))}
                  {isHoliday && (
                    <p className="mt-2 rounded-[12px] bg-[#C79A3B]/10 p-3 text-sm text-[var(--ink-primary)]">
                      Buổi này nghỉ theo lịch ngày lễ — không cần điểm danh.
                    </p>
                  )}
                </>
              )}

              {sessionInfo.length > 0 && !isHoliday && (
                <>
                  <p className="mt-3 text-sm text-[var(--ink-primary)]">
                    Có mặt: {counts.present} · Học online: {counts.online} · Vắng có phép: {counts.excused} · Vắng
                    không phép: {counts.unexcused} · Chưa điểm danh: {counts.none}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        const next: Record<number, string> = {};
                        for (const s of students) next[s.enrollmentId] = "present";
                        setMarks(next);
                      }}
                    >
                      Tất cả có mặt
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={saveMut.isPending || selectedClassId == null}
                      onClick={() => saveMut.mutate()}
                    >
                      {saveMut.isPending ? "Đang lưu…" : "Lưu điểm danh"}
                    </button>
                  </div>
                  {saveMsg && <p className="mt-2 text-sm text-[var(--ink-primary)]">{saveMsg}</p>}

                  <div className="mt-4 overflow-x-auto">
                    <DataTable>
                      <THead>
                        <TR>
                          <TH>STT</TH>
                          <TH>Học sinh</TH>
                          <TH>Mã HS</TH>
                          <TH>Trạng thái</TH>
                        </TR>
                      </THead>
                      <tbody>
                        {students.map((s, i) => {
                          const current = marks[s.enrollmentId] ?? "";
                          return (
                            <TR key={s.enrollmentId}>
                              <TD className="tabular-nums">{i + 1}</TD>
                              <TD>
                                <button
                                  type="button"
                                  className="font-medium whitespace-nowrap text-[var(--accent-soft-ink)]"
                                  onClick={() => router.push(`/students/${s.studentId}`)}
                                >
                                  {s.studentName}
                                </button>
                                {s.note && <span className="block text-xs text-[var(--ink-muted)]">{s.note}</span>}
                              </TD>
                              <TD className="whitespace-nowrap">{s.studentCode}</TD>
                              <TD>
                                <div className="flex flex-wrap gap-1">
                                  {MARK_BUTTONS.map((b) => (
                                    <button
                                      key={b.value}
                                      type="button"
                                      aria-pressed={current === b.value}
                                      onClick={() =>
                                        setMarks((prev) => ({
                                          ...prev,
                                          [s.enrollmentId]: current === b.value ? "" : b.value,
                                        }))
                                      }
                                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                        current === b.value
                                          ? "bg-[var(--accent-soft-ink)] text-[var(--accent-ink)]"
                                          : "border border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                                      }`}
                                    >
                                      {b.label}
                                    </button>
                                  ))}
                                </div>
                              </TD>
                            </TR>
                          );
                        })}
                      </tbody>
                    </DataTable>
                    {students.length === 0 && (
                      <p className="p-3 text-sm text-[var(--ink-muted)]">Lớp này không có học sinh đang học trong ngày này.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
