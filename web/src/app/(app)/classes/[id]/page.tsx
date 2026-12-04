"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState, Select } from "@/components/ui";
import {
  DataTable,
  FilterBar,
  LedgerMetricStrip,
  PageHeader,
  SlidingTabs,
  StatusDot,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
  VietnameseMonthPicker,
  type MonthValue,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WD_FULL = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

function fmt(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("vi-VN") + "đ";
}
function curMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthToValue(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}
function valueToMonth(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...opts });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.error || `Lỗi ${res.status}`);
  return j.data as T;
}

type Slot = { id?: number; weekday: number; startTime: string; endTime: string; roomId: number; roomName?: string };
type Teacher = { staffId: number; staffName?: string; role: string; salaryPerSession: number };
type ClassStudent = {
  enrollmentId: number; studentId: number; code: string; name: string; school: string; phone: string;
  status: string; startDate: string; endDate: string | null;
  sessionsInMonth: number; pricePerSession: number; due: number; allocated: number; debt: number;
};
type Session = { date: string; weekday: number; startTime: string; endTime: string; roomName: string; isCancelled: boolean; isHoliday: boolean; isOnline: boolean };
type ClassDetail = {
  id: number; name: string; subject: string; grade: number; type: string;
  defaultTuitionPerSession: number; slots: Slot[]; teachers: Teacher[];
  students: ClassStudent[]; sessions: Session[];
  sessionsHeld: number; sessionsCancelled: number; tuitionGross: number; roomCost: number;
};
type Room = { id: number; name: string; defaultPrice: number };
type Staff = { id: number; name: string; role: string };

const STATUS_TONE: Record<string, "positive" | "warning" | "danger" | "neutral"> = {
  "Đang học": "positive",
  "Bảo lưu": "warning",
  "Đã nghỉ": "danger",
  "Chuyển lớp": "neutral",
};

export default function ClassDetailPage({ params }: { params: { id: string } }) {
  const classId = params.id;
  const [data, setData] = useState<ClassDetail | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [month, setMonth] = useState(curMonth());
  const [tab, setTab] = useState<"students" | "sessions" | "tuition" | "settings">("students");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // students tab
  const [statusFilter, setStatusFilter] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "debt" | "due">("name");
  const [nameQ, setNameQ] = useState("");

  // settings form
  const [fName, setFName] = useState("");
  const [fSubject, setFSubject] = useState("Toán");
  const [fGrade, setFGrade] = useState(9);
  const [fType, setFType] = useState("Liên kết");
  const [fTuition, setFTuition] = useState(300000);
  const [fSlots, setFSlots] = useState<Slot[]>([]);
  const [fTeachers, setFTeachers] = useState<Teacher[]>([]);
  const [saving, setSaving] = useState(false);

  // month price
  const [monthPrice, setMonthPrice] = useState<number | null>(null);
  const [monthPriceInput, setMonthPriceInput] = useState("");
  const [mpSaving, setMpSaving] = useState(false);

  async function load(m = month) {
    setLoading(true);
    setErr("");
    try {
      const d = await api<ClassDetail>(`/api/classes/${classId}?month=${m}`);
      setData(d);
      setFName(d.name); setFSubject(d.subject); setFGrade(d.grade);
      setFType(d.type); setFTuition(d.defaultTuitionPerSession);
      setFSlots(d.slots || []); setFTeachers(d.teachers || []);
      const mp = await api<{ price: number | null }>(`/api/classes/${classId}/month-price?month=${m}`).catch(() => ({ price: null }));
      setMonthPrice(mp.price ?? null);
      setMonthPriceInput(mp.price != null ? String(mp.price) : "");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được lớp");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api<Room[]>("/api/rooms").then(setRooms).catch(() => {});
    api<Staff[]>("/api/staff").then(setStaff).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(month); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month]);

  const students = useMemo(() => {
    const list = (data?.students || []).filter((s) => {
      if (statusFilter && s.status !== statusFilter) return false;
      if (nameQ && !s.name.toLowerCase().includes(nameQ.toLowerCase())) return false;
      return true;
    });
    const sorted = [...list];
    if (sortKey === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, "vi"));
    if (sortKey === "debt") sorted.sort((a, b) => b.debt - a.debt);
    if (sortKey === "due") sorted.sort((a, b) => b.due - a.due);
    return sorted;
  }, [data, statusFilter, sortKey, nameQ]);

  const totals = useMemo(() => {
    const ss = data?.students || [];
    return {
      count: ss.length,
      due: ss.reduce((a, s) => a + (s.due || 0), 0),
      allocated: ss.reduce((a, s) => a + (s.allocated || 0), 0),
      debt: ss.reduce((a, s) => a + (s.debt || 0), 0),
    };
  }, [data]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    if (!fName.trim()) { setErr("Nhập tên lớp."); return; }
    const validSlots = fSlots.filter((s) => s.roomId > 0);
    if (validSlots.length === 0) { setErr("Mỗi buổi học cần có phòng."); return; }
    setSaving(true);
    try {
      // PUT giữ nguyên id slot: slot cũ gửi kèm id, slot mới không có id,
      // slot đã bỏ khỏi danh sách sẽ bị server xóa. Không xóa-tạo lại toàn bộ.
      await api(`/api/classes/${classId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fName.trim(), subject: fSubject, grade: Number(fGrade), type: fType,
          defaultTuitionPerSession: Number(fTuition),
          slots: validSlots.map(({ id, weekday, startTime, endTime, roomId }) => ({ id, weekday, startTime, endTime, roomId })),
          teachers: fTeachers.filter((t) => t.staffId > 0),
        }),
      });
      setMsg("Đã lưu thiết lập lớp. Lưu ý: đổi học phí mặc định chỉ áp dụng từ tháng hiện tại trở đi — các tháng đã qua được khóa giá, không tính lại.");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không lưu được");
    } finally {
      setSaving(false);
    }
  }

  async function saveMonthPrice(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    setMpSaving(true);
    try {
      const price = monthPriceInput.trim() === "" ? null : Number(monthPriceInput);
      await api(`/api/classes/${classId}/month-price`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, price }),
      });
      setMonthPrice(price);
      setMsg(price == null ? `Đã xóa giá riêng tháng ${month} (dùng lại học phí mặc định).` : `Đã đặt giá tháng ${month}: ${fmt(price)}/buổi. Chỉ áp dụng đúng tháng này.`);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không đặt được giá tháng");
    } finally {
      setMpSaving(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <PageHeader title="Chi tiết lớp" />
        <TableSkeleton
          columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-16" }, { width: "w-24" }]}
          rows={8}
        />
      </div>
    );
  }
  if (!data) return <EmptyState title={err || "Không tìm thấy lớp."} />;

  return (
    <div className="space-y-4">
      <PageHeader
        title={data.name}
        info={
          <span className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--ink-muted)]">
            <StatusDot tone={data.type === "Tự mở" ? "warning" : "neutral"} />
            <span className="truncate">
              {data.type} · {data.subject} · Khối {data.grade} · <span className="tabular-nums">{fmt(data.defaultTuitionPerSession)}/buổi</span>
            </span>
          </span>
        }
        actions={
          <>
            <Link href="/classes" className="btn-ghost">
              Lớp học
            </Link>
            <Link href={`/attendance?classId=${classId}&date=${todayStr()}`} className="btn-ghost">
              Điểm danh
            </Link>
            <Link href={`/acceptance?classId=${classId}`} className="btn-ghost">
              Nghiệm thu phòng
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <SlidingTabs
          tabs={[
            { id: "students", label: "Học sinh", count: totals.count },
            { id: "sessions", label: "Lịch học & buổi học" },
            { id: "tuition", label: "Học phí" },
            { id: "settings", label: "Thiết lập lớp" },
          ]}
          activeId={tab}
          onChange={(id) => setTab(id as typeof tab)}
        />
        <VietnameseMonthPicker value={monthToValue(month)} onChange={(v) => setMonth(valueToMonth(v))} />
      </div>

      {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
      {msg && <p className="text-sm text-[var(--ink-secondary)]">{msg}</p>}

      {tab === "students" && (
        <div className="space-y-3">
          <FilterBar>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <input className="input max-w-xs" placeholder="Tìm tên học sinh…" value={nameQ} onChange={(e) => setNameQ(e.target.value)} aria-label="Tìm tên học sinh" />
              <Select
                value={statusFilter}
                options={[
                  { value: "", label: "Tất cả trạng thái" },
                  ...["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp"].map((s) => ({ value: s, label: s })),
                ]}
                onChange={(v) => setStatusFilter(String(v))}
                buttonContent={statusFilter ? `Trạng thái: ${statusFilter}` : "Trạng thái"}
                activeDot={statusFilter !== ""}
                ariaLabel="Lọc theo trạng thái"
                className="w-44"
              />
              <Select
                value={sortKey}
                options={[
                  { value: "name", label: "Tên A–Z" },
                  { value: "debt", label: "Còn nợ nhiều nhất" },
                  { value: "due", label: "Học phí tháng cao nhất" },
                ]}
                onChange={(v) => setSortKey(v as "name" | "debt" | "due")}
                buttonContent="Sắp xếp"
                ariaLabel="Sắp xếp học sinh"
                className="w-40"
              />
            </div>
            <p className="tabular-nums text-[13px] text-[var(--ink-muted)]">
              Sĩ số: {totals.count} · Phải đóng tháng {month}: {fmt(totals.due)} · Đã đóng: {fmt(totals.allocated)} · Còn nợ: {fmt(totals.debt)}
            </p>
          </FilterBar>
          {loading ? (
            <TableSkeleton
              columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-16" }, { width: "w-24" }, { width: "w-24" }, { width: "w-24" }]}
              rows={8}
            />
          ) : students.length === 0 ? (
            <EmptyState title="Không có học sinh nào." />
          ) : (
            <div className="card overflow-hidden">
            <DataTable>
              <THead>
                <TR>
                  <TH>Học sinh</TH>
                  <TH>Liên hệ</TH>
                  <TH>Trạng thái</TH>
                  <TH align="right">Buổi đã học trong tháng</TH>
                  <TH align="right">Học phí tháng</TH>
                  <TH align="right">Đã đóng</TH>
                  <TH align="right">Còn nợ</TH>
                </TR>
              </THead>
              <tbody>
                {students.map((s) => (
                  <TR key={s.enrollmentId}>
                    <TD>
                      <Link className="font-medium text-[var(--ink-primary)] hover:underline" href={`/students/${s.studentId}`}>
                        {s.name}
                      </Link>
                      <span className="ml-2 text-[12.5px] tabular-nums text-[var(--ink-muted)]">{s.code}</span>
                    </TD>
                    <TD>
                      <div>{s.school || "—"}</div>
                      <div className="mt-0.5 text-[12.5px] tabular-nums text-[var(--ink-muted)]">{s.phone || "—"}</div>
                    </TD>
                    <TD>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        <StatusDot tone={STATUS_TONE[s.status] ?? "neutral"} />
                        {s.status}
                      </span>
                      <div className="mt-0.5 text-[12.5px] tabular-nums text-[var(--ink-muted)]">
                        {s.startDate ? `Từ ${s.startDate}` : "—"}
                      </div>
                    </TD>
                    <TD align="right">
                      <span className="tabular-nums">{s.sessionsInMonth}</span>
                    </TD>
                    <TD align="right">{fmt(s.due)}</TD>
                    <TD align="right">{fmt(s.allocated)}</TD>
                    <TD align="right">
                      <span className={`font-medium tabular-nums ${s.debt > 0 ? "text-[var(--danger)]" : "text-[var(--ink-muted)]"}`}>
                        {fmt(s.debt)}
                      </span>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
            </div>
          )}
        </div>
      )}

      {tab === "sessions" && (
        <div className="space-y-3">
          <p className="tabular-nums text-[13.5px] text-[var(--ink-secondary)]">
            Tháng {month}: đã diễn ra {data.sessionsHeld} buổi · đã hủy {data.sessionsCancelled} buổi · học phí gộp {fmt(data.tuitionGross)} · tiền phòng {fmt(data.roomCost)}.
            Buổi đã hủy vẫn hiển thị (mờ, kèm “Đã hủy”) và không tính vào tổng nào.
          </p>
          {(data.sessions || []).length === 0 ? (
            <EmptyState title="Tháng này không có buổi nào." />
          ) : (
            <div className="card overflow-hidden">
            <DataTable>
              <THead>
                <TR>
                  <TH>Ngày</TH>
                  <TH>Thứ</TH>
                  <TH>Giờ</TH>
                  <TH>Phòng</TH>
                  <TH>Trạng thái</TH>
                </TR>
              </THead>
              <tbody>
                {(data.sessions || []).map((s) => (
                  <TR key={s.date} className={s.isCancelled || s.isHoliday ? "opacity-50" : undefined}>
                    <TD>
                      <span className="tabular-nums">{s.date}</span>
                    </TD>
                    <TD>{WD_FULL[s.weekday] || ""}</TD>
                    <TD>
                      <span className="tabular-nums">{s.startTime}–{s.endTime}</span>
                    </TD>
                    <TD>{s.roomName}</TD>
                    <TD>
                      {s.isCancelled ? "Đã hủy" : s.isHoliday ? "Nghỉ lễ" : s.isOnline ? "Online" : "Bình thường"}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
            </div>
          )}
        </div>
      )}

      {tab === "tuition" && (
        <div className="space-y-4">
          <div className="card p-5">
            <LedgerMetricStrip
              items={[
                { label: `Học phí gộp tháng ${month}`, value: fmt(data.tuitionGross) },
                { label: "Đã đóng (phân bổ)", value: fmt(totals.allocated) },
                { label: "Còn nợ", value: fmt(totals.debt) },
                { label: "Tiền phòng tháng", value: fmt(data.roomCost) },
              ]}
            />
          </div>
          <form onSubmit={saveMonthPrice} className="card flex flex-wrap items-end gap-3 p-5">
            <div>
              <label className="label">Đặt giá tháng này ({month}) — đ/buổi</label>
              <input className="input w-48" type="number" min={0} step={5000} value={monthPriceInput} onChange={(e) => setMonthPriceInput(e.target.value)} placeholder={String(data.defaultTuitionPerSession)} />
            </div>
            <button className="btn-primary" disabled={mpSaving}>{mpSaving ? "Đang lưu…" : "Đặt giá tháng này"}</button>
            <p className="text-xs text-[var(--ink-muted)]">
              {monthPrice != null ? `Giá riêng tháng ${month}: ${fmt(monthPrice)}/buổi.` : `Chưa có giá riêng — đang dùng học phí mặc định ${fmt(data.defaultTuitionPerSession)}/buổi.`}
              {" "}Để trống rồi lưu để xóa giá riêng. Chỉ áp dụng đúng một tháng; đổi học phí mặc định không làm đổi tháng đã đặt giá riêng.
            </p>
          </form>
          <p className="text-sm text-[var(--ink-muted)]">
            Xem thống kê đầy đủ tại{" "}
            <Link className="font-medium text-[var(--accent)] hover:text-[var(--accent-hover)]" href="/tuition">Thống kê học phí</Link>.
          </p>
        </div>
      )}

      {tab === "settings" && (
        <form onSubmit={saveSettings} className="card space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label">Tên lớp *</label><input className="input" value={fName} onChange={(e) => setFName(e.target.value)} /></div>
            <div>
              <label className="label">Môn</label>
              <Select
                value={fSubject}
                options={["Toán", "Văn", "Anh văn"].map((m) => ({ value: m, label: m }))}
                onChange={(v) => setFSubject(String(v))}
                ariaLabel="Chọn môn"
              />
            </div>
            <div><label className="label">Khối</label><input className="input" type="number" min={6} max={12} value={fGrade} onChange={(e) => setFGrade(Number(e.target.value))} /></div>
            <div>
              <label className="label">Loại hình</label>
              <Select
                value={fType}
                options={[
                  { value: "Liên kết", label: "Liên kết" },
                  { value: "Tự mở", label: "Tự mở" },
                ]}
                onChange={(v) => setFType(String(v))}
                ariaLabel="Chọn loại hình"
              />
            </div>
            <div>
              <label className="label">Học phí mặc định/buổi (đ)</label>
              <input className="input" type="number" min={0} step={5000} value={fTuition} onChange={(e) => setFTuition(Number(e.target.value))} />
              <p className="mt-1 text-xs text-[var(--ink-muted)]">Đổi giá này chỉ áp dụng từ tháng hiện tại trở đi; các tháng đã qua giữ giá cũ (khóa giá).</p>
            </div>
          </div>

          <div>
            <p className="label">Buổi học trong tuần (ngày bắt đầu → tự sinh buổi; sửa tại chỗ, giữ nguyên id buổi)</p>
            {fSlots.map((s, i) => (
              <div key={s.id ?? `new-${i}`} className="mb-2 flex flex-wrap items-center gap-2">
                <Select
                  value={s.weekday}
                  options={WD.map((w, d) => ({ value: d, label: w }))}
                  onChange={(v) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, weekday: Number(v) } : x))}
                  ariaLabel="Chọn thứ"
                  className="w-24"
                />
                <input className="input w-28" type="time" value={s.startTime} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, startTime: e.target.value } : x))} />
                <span className="text-[var(--ink-muted)]">–</span>
                <input className="input w-28" type="time" value={s.endTime} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, endTime: e.target.value } : x))} />
                <Select
                  value={s.roomId}
                  options={[
                    { value: 0, label: "— Chọn phòng —" },
                    ...rooms.map((r) => ({ value: r.id, label: `${r.name} (${fmt(r.defaultPrice)})` })),
                  ]}
                  onChange={(v) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, roomId: Number(v) } : x))}
                  ariaLabel="Chọn phòng"
                  className="w-44"
                />
                {fSlots.length > 1 && (
                  <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setFSlots(fSlots.filter((_, j) => j !== i))}>Xóa buổi</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setFSlots([...fSlots, { weekday: 1, startTime: "17:30", endTime: "20:00", roomId: rooms[0]?.id ?? 0 }])}>+ Thêm buổi</button>
          </div>

          <div>
            <p className="label">Giáo viên — nhiều giáo viên, mỗi người một vai trò + lương/buổi riêng</p>
            {fTeachers.map((t, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <Select
                  value={t.staffId}
                  options={[
                    { value: 0, label: "— Chọn nhân sự —" },
                    ...staff.map((s) => ({ value: s.id, label: `${s.name} (${s.role})` })),
                  ]}
                  onChange={(v) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, staffId: Number(v) } : x))}
                  ariaLabel="Chọn nhân sự"
                  className="w-56"
                />
                <Select
                  value={t.role}
                  options={[
                    { value: "GV chính", label: "GV chính" },
                    { value: "GV phụ", label: "GV phụ" },
                    { value: "Trợ giảng", label: "Trợ giảng" },
                  ]}
                  onChange={(v) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, role: String(v) } : x))}
                  ariaLabel="Chọn vai trò"
                  className="w-36"
                />
                <input className="input w-40" type="number" min={0} step={25000} value={t.salaryPerSession} onChange={(e) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, salaryPerSession: Number(e.target.value) } : x))} />
                {fTeachers.length > 1 && (
                  <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setFTeachers(fTeachers.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setFTeachers([...fTeachers, { staffId: 0, role: "Trợ giảng", salaryPerSession: 375000 }])}>+ Thêm người</button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu thiết lập lớp"}</button>
            <p className="text-xs text-[var(--ink-muted)]">Lưu ý: sửa lớp giữ nguyên các buổi học nên các lệnh hủy/đổi phòng đã tạo ở Nghiệm thu không bị mất liên kết.</p>
          </div>
        </form>
      )}
    </div>
  );
}
