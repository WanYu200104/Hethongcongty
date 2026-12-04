"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, Select } from "@/components/ui";
import { DataTable, THead, TR, TH, TD, VietnameseMonthPicker, type MonthValue } from "@/components/primitives";
import { formatVND } from "@/components/ui/format";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import ClassForm, { type ClassListItem } from "../ClassForm";

export const dynamic = "force-dynamic";

const WD_FULL = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const WD_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const STATUS_RANK: Record<string, number> = { "Đang học": 0, "Bảo lưu": 1 };
const STATUS_OPTIONS = ["Tất cả", "Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp"];
const MARK_LABELS: Record<string, string> = {
  present: "Có mặt",
  excused: "Vắng có phép",
  unexcused: "Vắng không phép",
  online: "Học online",
  "": "—",
};

function monthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}
function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return `Tháng ${mo}/${y}`;
}
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}
function fmtDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  const wd = WD_SHORT[d.getUTCDay()];
  const [, m, day] = iso.split("-");
  return `${day}/${m} (${wd})`;
}
function nowMonth(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

type SlotItem = { id: number; weekday: number; startTime: string; endTime: string; teacherId: number | null; teacherName?: string; roomId: number | null; roomName?: string; roomPrice: number };
type TeacherItem = { staffId: number; staffName: string; role: string; salaryPerSession: number };
type StudentRow = {
  id: number; enrollmentId: number; code: string; name: string; school: string; status: string;
  startDate: string | null; endDate: string | null; sessions: number; due: number; allocated: number;
  debtMonth: number; totalDebt: number; balance: number;
};
type SessionRow = {
  date: string; slotId: number | null; overrideId: number | null; teacherId: number | null; teacherName: string;
  roomId: number | null; roomName: string; roomPrice: number; startTime: string; endTime: string;
  online: boolean; isMakeup: boolean; isExtra: boolean; cancelledByHoliday: boolean; isCancelled: boolean; note: string;
};
type AttendanceRow = { enrollmentId: number; studentName: string; studentCode: string; status: string; startDate: string | null; endDate: string | null; marks: Record<string, string> };
type ClassDetail = {
  id: number; name: string; subject: string; grade: number | string; type: string;
  startDate: string | null; endDate: string | null; note: string; defaultTuitionPerSession: number;
  monthPrice: number | null; month: string;
  slots: SlotItem[]; teachers: TeacherItem[]; students: StudentRow[]; sessions: SessionRow[];
  stats: { sessionsHeld: number; sessionsCancelled: number; tuitionGross: number; teacherCost: number; taCost: number; roomCost: number; collectedInMonth: number; totalDebt: number };
  warnings: { id: number; enrollmentId: number; name: string; status: string; message: string }[];
  attendance: AttendanceRow[];
};
type StaffItem = { id: number; name: string; role: string };
type RoomItem = { id: number; name: string; defaultPrice: number };

function sessionStatusLabel(s: SessionRow): string {
  if (s.cancelledByHoliday) return "Nghỉ (trung tâm/ngày nghỉ)";
  if (s.isCancelled) return "Đã hủy";
  if (s.isMakeup) return "Học bù";
  if (s.isExtra) return "Buổi thêm";
  if (s.online) return "Học online";
  return "Bình thường";
}

export default function ClassDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState<MonthValue>(nowMonth);
  const [tab, setTab] = useState<"students" | "attendance" | "sessions">("students");
  const [filter, setFilter] = useState("Tất cả");
  const [showForm, setShowForm] = useState(false);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [overrideSession, setOverrideSession] = useState<SessionRow | null>(null);

  const detailQ = useQuery({
    queryKey: ["class-detail", id, monthStr(month)],
    queryFn: () => apiFetch<ClassDetail>(`/api/classes/${id}?month=${monthStr(month)}`),
    placeholderData: keepPreviousData,
  });
  const staffQ = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<StaffItem[]>("/api/staff").catch(() => [] as StaffItem[]),
    placeholderData: keepPreviousData,
  });
  const roomsQ = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<RoomItem[]>("/api/rooms").catch(() => [] as RoomItem[]),
    placeholderData: keepPreviousData,
  });

  const detail = detailQ.data;
  const m = monthStr(month);
  const now = nowMonth();
  const isPastMonth = month.year < now.year || (month.year === now.year && month.month < now.month);

  const markMut = useMutation({
    mutationFn: (args: { enrollmentId: number; date: string; status: string }) =>
      apiFetch("/api/attendance/one", { method: "POST", body: JSON.stringify(args) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-detail", id] }),
  });

  const teachers = detail?.teachers ?? [];
  const mainTeachers = teachers.filter((t) => t.role === "GV chính");
  const secondaryTeachers = teachers.filter((t) => t.role === "GV phụ");
  const tas = teachers.filter((t) => t.role === "Trợ giảng");
  const classTeacherIds = new Set(teachers.map((t) => t.staffId));
  const extraSlotTeachers = (detail?.slots ?? [])
    .filter((s) => s.teacherId != null && !classTeacherIds.has(s.teacherId))
    .map((s) => s.teacherName ?? "")
    .filter(Boolean);
  const slotTeachersLabel = useMemo(() => {
    const slots = detail?.slots ?? [];
    const multiple = new Set(slots.map((s) => s.teacherId)).size > 1;
    return slots
      .slice()
      .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime))
      .map((s) => `${WD_FULL[s.weekday % 7]} ${s.startTime}–${s.endTime}${multiple && s.teacherName ? ` (${s.teacherName})` : ""}`)
      .join("; ");
  }, [detail?.slots]);

  const students = useMemo(() => {
    const rows = (detail?.students ?? []).slice();
    rows.sort((a, b) => (STATUS_RANK[a.status] ?? 2) - (STATUS_RANK[b.status] ?? 2) || a.name.localeCompare(b.name, "vi"));
    return filter === "Tất cả" ? rows : rows.filter((s) => s.status === filter);
  }, [detail?.students, filter]);

  const attendanceRows = useMemo(() => {
    const rows = (detail?.attendance ?? []).slice();
    rows.sort((a, b) => (STATUS_RANK[a.status] ?? 2) - (STATUS_RANK[b.status] ?? 2) || a.studentName.localeCompare(b.studentName, "vi"));
    return filter === "Tất cả" ? rows : rows.filter((r) => r.status === filter);
  }, [detail?.attendance, filter]);

  const heldSessions = useMemo(
    () => (detail?.sessions ?? []).filter((s) => !s.isCancelled && !s.cancelledByHoliday),
    [detail?.sessions],
  );

  const inWindow = (row: AttendanceRow, date: string) =>
    row.status === "Đang học" &&
    (!row.startDate || date >= row.startDate.slice(0, 10)) &&
    (!row.endDate || date <= row.endDate.slice(0, 10));

  if (detailQ.isPending) return <p className="text-sm text-[var(--ink-muted)]">Đang tải lớp học…</p>;
  if (!detail) return <p className="text-sm text-[var(--ink-muted)]">Không tìm thấy lớp học.</p>;

  const stats = detail.stats;
  const classForForm: ClassListItem = {
    id: detail.id,
    name: detail.name,
    subject: detail.subject,
    grade: detail.grade,
    type: detail.type,
    startDate: detail.startDate,
    endDate: detail.endDate,
    note: detail.note,
    defaultTuitionPerSession: detail.defaultTuitionPerSession,
    studentCount: detail.students.length,
    slots: detail.slots.map((s) => ({ ...s, teacherId: s.teacherId ?? null, roomId: s.roomId ?? null })),
    teachers: detail.teachers,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost px-2" onClick={() => router.push("/classes")}>
          ‹ Lớp học
        </button>
        <h1 className="text-lg font-semibold text-[var(--ink-primary)]">{detail.name}</h1>
        <span
          className={`rounded px-1.5 py-0.5 text-xs font-medium ${
            detail.type === "Tự mở" ? "bg-[var(--badge-open-bg)] text-[var(--badge-open-text)]" : "bg-[var(--badge-linked-bg)] text-[var(--badge-linked-text)]"
          }`}
        >
          {detail.type}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-sm text-[var(--ink-muted)]">Tháng của lớp</span>
          <VietnameseMonthPicker value={month} onChange={setMonth} />
          <button type="button" className="btn-secondary" onClick={() => setShowForm(true)}>
            Thiết lập lớp
          </button>
        </div>
      </div>

      <div className="card p-4">
        <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[var(--ink-muted)]">Giáo viên chính</dt>
            <dd className="font-medium text-[var(--ink-primary)]">
              {mainTeachers.length > 0 ? mainTeachers.map((t) => t.staffName).join(", ") : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">Giáo viên phụ</dt>
            <dd className="font-medium text-[var(--ink-primary)]">
              {[...secondaryTeachers.map((t) => t.staffName), ...extraSlotTeachers].filter(Boolean).join(", ") || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">Trợ giảng</dt>
            <dd className="font-medium text-[var(--ink-primary)]">
              {tas.length > 0 ? tas.map((t) => t.staffName).join(", ") : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">Lịch học</dt>
            <dd className="font-medium text-[var(--ink-primary)]">{slotTeachersLabel || "—"}</dd>
          </div>
        </dl>
        {detail.note && <p className="mt-2 text-sm text-[var(--ink-muted)]">Ghi chú: {detail.note}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Buổi đã học tháng này", value: `${stats.sessionsHeld} buổi` },
          { label: "Học phí phải thu", value: formatVND(stats.tuitionGross) },
          { label: "Đã thu trong tháng", value: formatVND(stats.collectedInMonth) },
          { label: "Tổng còn nợ", value: formatVND(stats.totalDebt) },
        ].map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs text-[var(--ink-muted)]">{s.label}</p>
            <p className="mt-1 whitespace-nowrap text-lg font-semibold text-[var(--ink-primary)]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 border-b border-[var(--border-subtle)]">
        {(
          [
            ["students", "Học sinh"],
            ["attendance", "Điểm danh"],
            ["sessions", "Buổi học & học phí"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-2 text-sm font-medium ${
              tab === key
                ? "border-b-2 border-[var(--accent-soft-ink)] text-[var(--accent-soft-ink)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "students" && (
        <StudentsTab
          detail={detail}
          students={students}
          filter={filter}
          setFilter={setFilter}
          onAdd={() => setShowAddStudent(true)}
          onBulk={() => setShowBulk(true)}
        />
      )}
      {tab === "attendance" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-[var(--ink-muted)]">Trạng thái</label>
            <Select
              value={filter}
              options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
              onChange={(v) => setFilter(String(v))}
              ariaLabel="Lọc theo trạng thái"
            />
            <span className="ml-auto text-sm text-[var(--ink-muted)]">
              {monthLabel(m)} — {heldSessions.length} buổi đã học
            </span>
          </div>
          <div className="card overflow-x-auto">
            <DataTable>
              <THead>
                <TR>
                  <TH>Học sinh</TH>
                  {heldSessions.map((s) => (
                    <TH key={s.date}>{fmtDay(s.date)}</TH>
                  ))}
                </TR>
              </THead>
              <tbody>
                {attendanceRows.map((row) => (
                  <TR key={row.enrollmentId}>
                    <TD>
                      <span className="font-medium whitespace-nowrap text-[var(--accent-soft-ink)]">{row.studentName}</span>
                      <span className="block whitespace-nowrap text-xs text-[var(--ink-muted)]">
                        {row.studentCode} · {row.status}
                      </span>
                    </TD>
                    {heldSessions.map((s) => {
                      const markable = inWindow(row, s.date);
                      const mark = row.marks[s.date] ?? "";
                      return (
                        <TD key={s.date}>
                          {markable ? (
                            <Select
                              value={mark}
                              options={[
                                { value: "", label: "—" },
                                { value: "present", label: "Có mặt" },
                                { value: "excused", label: "Vắng có phép" },
                                { value: "unexcused", label: "Vắng không phép" },
                                { value: "online", label: "Học online" },
                              ]}
                              onChange={(v) =>
                                markMut.mutate({ enrollmentId: row.enrollmentId, date: s.date, status: String(v) })
                              }
                              ariaLabel={`Điểm danh ${row.studentName} ngày ${fmtDate(s.date)}`}
                              className="w-32"
                            />
                          ) : (
                            <span className="text-xs text-[var(--ink-muted)]">
                              {MARK_LABELS[mark] ?? "—"}
                              {row.status !== "Đang học" ? " — chỉ xem" : ""}
                            </span>
                          )}
                        </TD>
                      );
                    })}
                  </TR>
                ))}
              </tbody>
            </DataTable>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Học sinh vắng (có phép hay không phép) vẫn tính học phí buổi đó; chỉ buổi trung tâm hủy mới giảm số buổi
            trong tháng. Chỉ học sinh đang học và trong thời gian ghi danh mới điểm danh được.
          </p>
        </div>
      )}
      {tab === "sessions" && (
        <SessionsTab
          key={m}
          detail={detail}
          month={m}
          isPastMonth={isPastMonth}
          staffList={staffQ.data ?? []}
          rooms={roomsQ.data ?? []}
          onOverride={setOverrideSession}
        />
      )}

      {showForm && (
        <ClassForm
          initial={classForForm}
          staffList={staffQ.data ?? []}
          rooms={roomsQ.data ?? []}
          onClose={() => setShowForm(false)}
        />
      )}
      {showAddStudent && (
        <AddStudentModal
          classId={detail.id}
          classStartDate={detail.startDate}
          onClose={() => setShowAddStudent(false)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["class-detail", id] });
            setShowAddStudent(false);
          }}
        />
      )}
      {showBulk && (
        <BulkAddModal
          classId={detail.id}
          classStartDate={detail.startDate}
          onClose={() => setShowBulk(false)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["class-detail", id] });
            setShowBulk(false);
          }}
        />
      )}
      {overrideSession && (
        <SessionOverrideModal
          session={overrideSession}
          classId={detail.id}
          enrollmentIds={(detail.attendance ?? []).map((r) => r.enrollmentId)}
          staffList={staffQ.data ?? []}
          rooms={roomsQ.data ?? []}
          onClose={() => setOverrideSession(null)}
          onSaved={() => {
            queryClient.invalidateQueries({ queryKey: ["class-detail", id] });
            setOverrideSession(null);
          }}
        />
      )}
    </div>
  );
}

function StudentsTab({
  detail,
  students,
  filter,
  setFilter,
  onAdd,
  onBulk,
}: {
  detail: ClassDetail;
  students: StudentRow[];
  filter: string;
  setFilter: (v: string) => void;
  onAdd: () => void;
  onBulk: () => void;
}) {
  const router = useRouter();
  return (
    <div className="space-y-3">
      {detail.warnings.length > 0 && (
        <div className="rounded-[16px] border border-[#C79A3B] bg-[#C79A3B]/10 p-3 text-sm text-[var(--ink-primary)]">
          {detail.warnings.map((w) => (
            <p key={w.id}>⚠ {w.message}</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary" onClick={onAdd}>
          + Thêm học sinh
        </button>
        <button type="button" className="btn-secondary" onClick={onBulk}>
          Thêm hàng loạt
        </button>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-sm text-[var(--ink-muted)]">Trạng thái</label>
          <Select
            value={filter}
            options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
            onChange={(v) => setFilter(String(v))}
            ariaLabel="Lọc theo trạng thái"
          />
        </div>
      </div>
      <div className="card overflow-hidden">
        <DataTable>
          <THead>
            <TR>
              <TH>Học sinh</TH>
              <TH>Trường</TH>
              <TH>Trạng thái</TH>
              <TH align="right">Buổi</TH>
              <TH align="right">Phải đóng</TH>
              <TH align="right">Đã đóng</TH>
              <TH align="right">Còn nợ</TH>
            </TR>
          </THead>
          <tbody>
            {students.map((s) => (
              <TR key={s.enrollmentId} onClick={() => router.push(`/students/${s.id}`)} className="cursor-pointer">
                <TD>
                  <span className="font-medium whitespace-nowrap text-[var(--accent-soft-ink)]">{s.name}</span>
                  <span className="block whitespace-nowrap text-xs text-[var(--ink-muted)]">{s.code}</span>
                </TD>
                <TD className="whitespace-nowrap">{s.school || "—"}</TD>
                <TD className="whitespace-nowrap">{s.status}</TD>
                <TD align="right" className="tabular-nums">
                  {s.sessions}
                </TD>
                <TD align="right" className="tabular-nums">
                  {formatVND(s.due)}
                </TD>
                <TD align="right" className="tabular-nums">
                  {formatVND(s.allocated)}
                </TD>
                <TD align="right" className="tabular-nums">
                  {formatVND(s.totalDebt)}
                </TD>
              </TR>
            ))}
          </tbody>
        </DataTable>
        {students.length === 0 && <p className="p-4 text-sm text-[var(--ink-muted)]">Chưa có học sinh nào ở trạng thái này.</p>}
      </div>
    </div>
  );
}

function SessionsTab({
  detail,
  month,
  isPastMonth,
  staffList,
  rooms,
  onOverride,
}: {
  detail: ClassDetail;
  month: string;
  isPastMonth: boolean;
  staffList: StaffItem[];
  rooms: RoomItem[];
  onOverride: (s: SessionRow) => void;
}) {
  const queryClient = useQueryClient();
  const [priceInput, setPriceInput] = useState<string>(detail.monthPrice != null ? String(detail.monthPrice) : "");
  const [confirm, setConfirm] = useState<null | { price: number; studentsAffected: number; debtBefore: number; debtAfter: number; dueBefore: number; dueAfter: number }>(null);
  const [priceErr, setPriceErr] = useState("");
  const [saving, setSaving] = useState(false);

  const setPrice = async (price: number | null) => {
    setPriceErr("");
    if (price != null && !(price > 0)) {
      setPriceErr("Giá buổi phải lớn hơn 0.");
      return;
    }
    if (price != null && isPastMonth) {
      const preview = await apiFetch<{
        studentsAffected: number; debtBefore: number; debtAfter: number; dueBefore: number; dueAfter: number;
      }>(`/api/classes/${detail.id}/month-price`, {
        method: "POST",
        body: JSON.stringify({ month, price, preview: true }),
      });
      setConfirm({ price, ...preview });
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/classes/${detail.id}/month-price`, {
        method: "POST",
        body: JSON.stringify({ month, price }),
      });
      await queryClient.invalidateQueries({ queryKey: ["class-detail", detail.id] });
    } catch (e) {
      setPriceErr(e instanceof Error ? e.message : "Không đặt được giá tháng này");
    } finally {
      setSaving(false);
    }
  };

  const doConfirmedSave = async () => {
    if (!confirm) return;
    setSaving(true);
    try {
      await apiFetch(`/api/classes/${detail.id}/month-price`, {
        method: "POST",
        body: JSON.stringify({ month, price: confirm.price }),
      });
      setConfirm(null);
      await queryClient.invalidateQueries({ queryKey: ["class-detail", detail.id] });
    } catch (e) {
      setPriceErr(e instanceof Error ? e.message : "Không đặt được giá tháng này");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label">Giá buổi tháng {monthLabel(month)} (đ)</label>
          <input
            className="input w-48"
            type="number"
            value={priceInput}
            placeholder={String(detail.defaultTuitionPerSession)}
            onChange={(e) => setPriceInput(e.target.value)}
            aria-label={`Giá buổi tháng ${monthLabel(month)}`}
          />
        </div>
        <button type="button" className="btn-primary" disabled={saving} onClick={() => setPrice(Number(priceInput))}>
          Đặt giá tháng này
        </button>
        <button type="button" className="btn-secondary" disabled={saving} onClick={() => setPrice(null)}>
          Dùng giá mặc định
        </button>
        <span className="text-sm text-[var(--ink-muted)]">
          Giá mặc định: {formatVND(detail.defaultTuitionPerSession)}/buổi
        </span>
        {priceErr && <p className="w-full text-sm text-[var(--danger)]">{priceErr}</p>}
      </div>

      <p className="text-sm text-[var(--ink-primary)]">
        Lương GV tháng: <b>{formatVND(detail.stats.teacherCost)}</b> · Lương TG:{" "}
        <b>{formatVND(detail.stats.taCost)}</b> · Tiền phòng (gồm VAT): <b>{formatVND(detail.stats.roomCost)}</b>
      </p>

      <div className="card overflow-hidden">
        <DataTable>
          <THead>
            <TR>
              <TH>Ngày</TH>
              <TH>Giờ</TH>
              <TH>Giáo viên</TH>
              <TH>Phòng</TH>
              <TH>Trạng thái</TH>
              <TH>{""}</TH>
            </TR>
          </THead>
          <tbody>
            {detail.sessions.map((s) => (
              <TR key={`${s.date}-${s.slotId ?? "x"}`} className={s.isCancelled || s.cancelledByHoliday ? "opacity-60" : undefined}>
                <TD className="whitespace-nowrap">{fmtDate(s.date)}</TD>
                <TD className="whitespace-nowrap tabular-nums">
                  {s.startTime}–{s.endTime}
                </TD>
                <TD className="whitespace-nowrap">{s.teacherName || "—"}</TD>
                <TD className="whitespace-nowrap">{s.online ? "Online" : s.roomName || "—"}</TD>
                <TD>
                  <span className="whitespace-nowrap">{sessionStatusLabel(s)}</span>
                  {s.note && <span className="block text-xs text-[var(--ink-muted)]">{s.note}</span>}
                </TD>
                <TD align="right">
                  {!s.cancelledByHoliday && !s.isCancelled && (
                    <button type="button" className="text-sm text-[var(--accent-soft-ink)]" onClick={() => onOverride(s)}>
                      Điều chỉnh buổi
                    </button>
                  )}
                </TD>
              </TR>
            ))}
          </tbody>
        </DataTable>
        {detail.sessions.length === 0 && (
          <p className="p-4 text-sm text-[var(--ink-muted)]">Tháng này lớp chưa có buổi học nào.</p>
        )}
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={() => setConfirm(null)}>
          <div className="soft-panel my-8 w-full max-w-lg rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal="true" aria-label="Xác nhận đổi giá tháng đã qua">
            <h2 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Đổi giá tháng đã qua</h2>
            <p className="text-sm text-[var(--ink-primary)]">
              Đặt giá {formatVND(confirm.price)}/buổi cho {monthLabel(month)} (tháng đã qua) sẽ tính lại sổ học phí của
              tháng này: {confirm.studentsAffected} học sinh bị ảnh hưởng, tổng nợ của tháng đổi từ{" "}
              {formatVND(confirm.debtBefore)} thành {formatVND(confirm.debtAfter)}.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setConfirm(null)}>
                Hủy
              </button>
              <button type="button" className="btn-primary" disabled={saving} onClick={doConfirmedSave}>
                {saving ? "Đang lưu…" : "Xác nhận đổi giá"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AddStudentModal({
  classId,
  classStartDate,
  onClose,
  onSaved,
}: {
  classId: number;
  classStartDate: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [school, setSchool] = useState("");
  const [phone, setPhone] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState("Đang học");
  const [note, setNote] = useState("");
  const [startDate, setStartDate] = useState(classStartDate ?? "");
  const [endDate, setEndDate] = useState("");
  const [reservedFrom, setReservedFrom] = useState("");
  const [enrollNote, setEnrollNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const warn = status === "Đã nghỉ" && !endDate ? "Học sinh đã nghỉ mà chưa có ngày nghỉ: hệ thống vẫn tính học phí. Hãy bổ sung ngày nghỉ." : status === "Bảo lưu" && !reservedFrom ? "Học sinh bảo lưu mà chưa có ngày bảo lưu: hệ thống vẫn tính học phí. Hãy bổ sung ngày bảo lưu." : "";

  async function save() {
    setError("");
    if (!name.trim()) { setError("Nhập họ tên học sinh."); return; }
    setSaving(true);
    try {
      const student = await apiFetch<{ id: number }>("/api/students", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), code: code.trim() || undefined, school, phone, parentName, parentPhone, address, status, note }),
      });
      await apiFetch("/api/enrollments", {
        method: "POST",
        body: JSON.stringify({
          studentId: student.id, classId, status, startDate: startDate || null,
          endDate: endDate || null, reservedFrom: reservedFrom || null, note: enrollNote,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thêm được học sinh");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="soft-panel my-8 w-full max-w-2xl rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Thêm học sinh">
        <h2 className="mb-4 text-[18px] font-semibold text-[var(--ink-primary)]">Thêm học sinh</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Họ và tên *</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Họ và tên học sinh" />
          </div>
          <div>
            <label className="label">Mã học sinh (để trống = tự sinh)</label>
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Mã học sinh" />
          </div>
          <div>
            <label className="label">Trường</label>
            <input className="input" value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Trường" />
          </div>
          <div>
            <label className="label">SĐT học sinh</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="SĐT học sinh" />
          </div>
          <div>
            <label className="label">Họ tên phụ huynh</label>
            <input className="input" value={parentName} onChange={(e) => setParentName(e.target.value)} aria-label="Họ tên phụ huynh" />
          </div>
          <div>
            <label className="label">SĐT phụ huynh</label>
            <input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} aria-label="SĐT phụ huynh" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Địa chỉ</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} aria-label="Địa chỉ" />
          </div>
          <div>
            <label className="label">Tình trạng</label>
            <Select
              value={status}
              options={["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp", "Chưa học"].map((s) => ({ value: s, label: s }))}
              onChange={(v) => setStatus(String(v))}
              ariaLabel="Tình trạng học sinh"
            />
          </div>
          <div>
            <label className="label">Ghi chú học sinh</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú học sinh" />
          </div>
          <div>
            <label className="label">Ngày bắt đầu học</label>
            <VietnameseDatePicker value={startDate} onChange={setStartDate} ariaLabel="Ngày bắt đầu học" className="w-full" />
          </div>
          <div>
            <label className="label">Ngày nghỉ học</label>
            <VietnameseDatePicker value={endDate} onChange={setEndDate} ariaLabel="Ngày nghỉ học" className="w-full" />
          </div>
          <div>
            <label className="label">Bảo lưu từ ngày</label>
            <VietnameseDatePicker value={reservedFrom} onChange={setReservedFrom} ariaLabel="Bảo lưu từ ngày" className="w-full" />
          </div>
          <div>
            <label className="label">Ghi chú ghi danh</label>
            <input className="input" value={enrollNote} onChange={(e) => setEnrollNote(e.target.value)} aria-label="Ghi chú ghi danh" />
          </div>
        </div>
        {warn && <p className="mt-3 rounded-[12px] bg-[#C79A3B]/10 p-2 text-sm text-[var(--ink-primary)]">⚠ {warn}</p>}
        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Thêm học sinh"}
          </button>
        </div>
      </div>
    </div>
  );
}

function BulkAddModal({
  classId,
  classStartDate,
  onClose,
  onSaved,
}: {
  classId: number;
  classStartDate: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [text, setText] = useState("");
  const [startDate, setStartDate] = useState(classStartDate ?? "");
  const [result, setResult] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) { setResult("Nhập ít nhất một dòng."); return; }
    setSaving(true);
    const errors: string[] = [];
    let created = 0;
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(";").map((p) => p.trim());
      const [name, school, phone, parentName, parentPhone] = parts;
      if (!name) { errors.push(`Dòng ${i + 1}: thiếu họ tên.`); continue; }
      try {
        const student = await apiFetch<{ id: number }>("/api/students", {
          method: "POST",
          body: JSON.stringify({ name, school: school ?? "", phone: phone ?? "", parentName: parentName ?? "", parentPhone: parentPhone ?? "", status: "Đang học" }),
        });
        await apiFetch("/api/enrollments", {
          method: "POST",
          body: JSON.stringify({ studentId: student.id, classId, status: "Đang học", startDate: startDate || null, endDate: null, reservedFrom: null, note: "" }),
        });
        created++;
      } catch (e) {
        errors.push(`Dòng ${i + 1}: ${e instanceof Error ? e.message : "lỗi"}`);
      }
    }
    setSaving(false);
    if (errors.length === 0) {
      onSaved();
    } else {
      setResult(`Đã thêm ${created} học sinh. ${errors.length} dòng chưa thêm được:\n${errors.join("\n")}`);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="soft-panel my-8 w-full max-w-2xl rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Thêm học sinh hàng loạt">
        <h2 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Thêm học sinh hàng loạt</h2>
        <p className="mb-3 text-sm text-[var(--ink-muted)]">
          Mỗi dòng một học sinh: Họ tên; Trường; SĐT HS; Họ tên PH; SĐT PH
        </p>
        <textarea
          className="input min-h-40 w-full"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Nguyễn Văn A; Trường THCS X; 0901234567; Nguyễn Văn B; 0907654321"}
          aria-label="Danh sách học sinh, mỗi dòng một học sinh"
        />
        <div className="mt-3">
          <label className="label">Ngày bắt đầu học chung</label>
          <VietnameseDatePicker value={startDate} onChange={setStartDate} ariaLabel="Ngày bắt đầu học chung" className="w-full" />
        </div>
        {result && <p className="mt-3 whitespace-pre-line text-sm text-[var(--ink-primary)]">{result}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang thêm…" : "Thêm hàng loạt"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SessionOverrideModal({
  session,
  classId,
  enrollmentIds,
  staffList,
  rooms,
  onClose,
  onSaved,
}: {
  session: SessionRow;
  classId: number;
  enrollmentIds: number[];
  staffList: StaffItem[];
  rooms: RoomItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<"cancel" | "online" | "substitute" | "room_change">(
    session.isCancelled ? "cancel" : session.online ? "online" : "substitute",
  );
  const [teacherId, setTeacherId] = useState(session.teacherId ?? 0);
  const [roomId, setRoomId] = useState(session.roomId ?? 0);
  const [roomPrice, setRoomPrice] = useState(session.roomPrice);
  const [note, setNote] = useState(session.note ?? "");
  const [applyToFollowing, setApplyToFollowing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [marksConfirm, setMarksConfirm] = useState<null | { count: number }>(null);

  async function createOverride(deleteMarks: boolean) {
    setSaving(true);
    try {
      await apiFetch("/api/acceptance/override", {
        method: "POST",
        body: JSON.stringify({
          classSessionId: session.slotId,
          date: session.date,
          kind,
          teacherId: kind === "substitute" ? teacherId || null : null,
          roomId: kind === "room_change" ? roomId || null : null,
          note,
          applyToFollowingWeeks: applyToFollowing,
        }),
      });
      if (deleteMarks) {
        for (const enrollmentId of enrollmentIds) {
          await apiFetch("/api/attendance/one", {
            method: "POST",
            body: JSON.stringify({ enrollmentId, date: session.date, status: "" }),
          }).catch(() => {});
        }
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được điều chỉnh");
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    setError("");
    if (!session.slotId) { setError("Buổi này không gắn với lịch cố định nên không điều chỉnh được."); return; }
    if (kind === "cancel") {
      const count = await apiFetch<{ count: number }>(
        `/api/attendance?date=${session.date}&classId=${classId}`,
      ).catch(() => ({ count: 0 }));
      if (count.count > 0) {
        setMarksConfirm({ count: count.count });
        return;
      }
    }
    await createOverride(false);
  }

  async function deleteOverride() {
    if (!session.overrideId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/acceptance/override/${session.overrideId}`, { method: "DELETE" });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được điều chỉnh");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="soft-panel my-8 w-full max-w-lg rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Điều chỉnh buổi học">
        <h2 className="mb-1 text-[18px] font-semibold text-[var(--ink-primary)]">Điều chỉnh buổi học</h2>
        <p className="mb-4 text-sm text-[var(--ink-muted)]">
          {fmtDate(session.date)} · {session.startTime}–{session.endTime} · {session.roomName}
        </p>
        {marksConfirm ? (
          <div>
            <p className="text-sm text-[var(--ink-primary)]">
              Buổi này đã có {marksConfirm.count} dấu điểm danh. Hủy buổi thì xử lý các dấu đó thế nào?
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setMarksConfirm(null)}>
                Quay lại
              </button>
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => createOverride(false)}>
                Giữ dấu điểm danh, hủy buổi
              </button>
              <button type="button" className="btn-primary" disabled={saving} onClick={() => createOverride(true)}>
                Xóa {marksConfirm.count} dấu điểm danh, hủy buổi
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="label">Loại điều chỉnh</label>
            <Select
              value={kind}
              options={[
                { value: "cancel", label: "Hủy buổi (trung tâm nghỉ)" },
                { value: "online", label: "Chuyển sang học online" },
                { value: "substitute", label: "Giáo viên dạy thay" },
                { value: "room_change", label: "Đổi phòng" },
              ]}
              onChange={(v) => setKind(v as "cancel" | "online" | "substitute" | "room_change")}
              ariaLabel="Loại điều chỉnh"
              className="mb-3 w-full"
            />
            {kind === "substitute" && (
              <div className="mb-3">
                <label className="label">Giáo viên dạy thay</label>
                <Select
                  value={teacherId}
                  options={[{ value: 0, label: "— Chọn giáo viên —" }, ...staffList.map((s) => ({ value: s.id, label: s.name }))]}
                  onChange={(v) => setTeacherId(Number(v))}
                  ariaLabel="Giáo viên dạy thay"
                  className="w-full"
                />
              </div>
            )}
            {kind === "room_change" && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Phòng mới</label>
                  <Select
                    value={roomId}
                    options={[{ value: 0, label: "— Chọn phòng —" }, ...rooms.map((r) => ({ value: r.id, label: r.name }))]}
                    onChange={(v) => {
                      const rid = Number(v);
                      const room = rooms.find((r) => r.id === rid);
                      setRoomId(rid);
                      if (room) setRoomPrice(room.defaultPrice);
                    }}
                    ariaLabel="Phòng mới"
                  />
                </div>
                <div>
                  <label className="label">Giá phòng/buổi (đ)</label>
                  <input className="input" type="number" value={roomPrice} onChange={(e) => setRoomPrice(Number(e.target.value))} aria-label="Giá phòng buổi mới" />
                </div>
              </div>
            )}
            <label className="label">Ghi chú</label>
            <input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú điều chỉnh" />
            {session.slotId != null && (
              <label className="mt-3 flex items-center gap-2 text-sm text-[var(--ink-primary)]">
                <input type="checkbox" checked={applyToFollowing} onChange={(e) => setApplyToFollowing(e.target.checked)} />
                Áp dụng cho các tuần sau
              </label>
            )}
            {session.overrideId != null && (
              <button type="button" className="mt-3 text-sm text-[var(--danger)]" onClick={deleteOverride}>
                Xóa điều chỉnh, khôi phục lịch gốc
              </button>
            )}
            {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={onClose}>
                Hủy
              </button>
              <button type="button" className="btn-primary" disabled={saving} onClick={save}>
                {saving ? "Đang lưu…" : "Lưu điều chỉnh"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
