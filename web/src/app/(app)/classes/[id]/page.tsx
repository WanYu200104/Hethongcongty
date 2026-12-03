"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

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

const STATUS_LABEL: Record<string, string> = {
  "Đang học": "Đang học", "Bảo lưu": "Bảo lưu", "Đã nghỉ": "Đã nghỉ", "Chuyển lớp": "Chuyển lớp",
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

  if (loading && !data) return <p className="text-sm text-stone-500">Đang tải…</p>;
  if (!data) return <p className="text-sm text-red-600">{err || "Không tìm thấy lớp."}</p>;

  const tabs: { key: typeof tab; label: string }[] = [
    { key: "students", label: "Học sinh" },
    { key: "sessions", label: "Lịch học & buổi học" },
    { key: "tuition", label: "Học phí" },
    { key: "settings", label: "Thiết lập lớp" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/classes" className="btn-ghost px-3 py-1 text-sm">← Lớp học</Link>
        <h1 className="text-xl font-bold">{data.name}</h1>
        <span className="rounded-full bg-brand-200 px-2 py-0.5 text-xs text-brand-800 dark:bg-brand-700 dark:text-brand-100">{data.type}</span>
        <span className="text-sm text-stone-500">{data.subject} · Khối {data.grade} · {fmt(data.defaultTuitionPerSession)}/buổi</span>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-xs text-stone-500">Tháng</label>
          <input className="input w-36" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.key} className={tab === t.key ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
        <Link className="btn-ghost px-3 py-1.5 text-sm" href={`/attendance?classId=${classId}&date=${todayStr()}`}>Điểm danh →</Link>
        <Link className="btn-ghost px-3 py-1.5 text-sm" href={`/acceptance?classId=${classId}`}>Nghiệm thu phòng →</Link>
      </div>

      {err && <p className="text-sm text-red-600">{err}</p>}
      {msg && <p className="text-sm text-green-700 dark:text-green-400">{msg}</p>}

      {tab === "students" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Tìm tên học sinh…" value={nameQ} onChange={(e) => setNameQ(e.target.value)} />
            <select className="input max-w-[180px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              {["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select className="input max-w-[200px]" value={sortKey} onChange={(e) => setSortKey(e.target.value as "name" | "debt" | "due")}>
              <option value="name">Sắp xếp: Tên A–Z</option>
              <option value="debt">Sắp xếp: Còn nợ nhiều nhất</option>
              <option value="due">Sắp xếp: Học phí tháng cao nhất</option>
            </select>
            <span className="ml-auto text-sm text-stone-500 self-center">Sĩ số: {totals.count} · Phải đóng tháng {month}: {fmt(totals.due)} · Đã đóng: {fmt(totals.allocated)} · Còn nợ: {fmt(totals.debt)}</span>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[950px] border-collapse">
              <thead>
                <tr>
                  <th className="th">Học sinh</th><th className="th">Trường</th><th className="th">SĐT</th>
                  <th className="th">Ngày bắt đầu</th><th className="th">Trạng thái</th>
                  <th className="th text-right">Buổi đã học trong tháng</th>
                  <th className="th text-right">Học phí tháng</th>
                  <th className="th text-right">Đã đóng</th><th className="th text-right">Còn nợ</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.enrollmentId} className="hover:bg-brand-50 dark:hover:bg-brand-800/40">
                    <td className="td font-medium"><Link className="text-brand-700 underline dark:text-brand-300" href={`/students/${s.studentId}`}>{s.name}</Link> <span className="text-xs text-stone-400">{s.code}</span></td>
                    <td className="td">{s.school || "—"}</td>
                    <td className="td">{s.phone || "—"}</td>
                    <td className="td">{s.startDate || "—"}</td>
                    <td className="td">{STATUS_LABEL[s.status] || s.status}</td>
                    <td className="td text-right">{s.sessionsInMonth}</td>
                    <td className="td text-right">{fmt(s.due)}</td>
                    <td className="td text-right">{fmt(s.allocated)}</td>
                    <td className={`td text-right font-medium ${s.debt > 0 ? "text-red-600" : ""}`}>{fmt(s.debt)}</td>
                  </tr>
                ))}
                {students.length === 0 && <tr><td className="td text-center text-stone-500" colSpan={9}>Không có học sinh nào.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "sessions" && (
        <div className="space-y-3">
          <p className="text-sm text-stone-500">
            Tháng {month}: đã diễn ra {data.sessionsHeld} buổi · đã hủy {data.sessionsCancelled} buổi · học phí gộp {fmt(data.tuitionGross)} · tiền phòng {fmt(data.roomCost)}.
            Buổi đã hủy vẫn hiển thị (mờ, kèm “Đã hủy”) và không tính vào tổng nào.
          </p>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse">
              <thead><tr><th className="th">Ngày</th><th className="th">Thứ</th><th className="th">Giờ</th><th className="th">Phòng</th><th className="th">Trạng thái</th></tr></thead>
              <tbody>
                {(data.sessions || []).map((s) => (
                  <tr key={s.date} className={s.isCancelled || s.isHoliday ? "opacity-50" : "hover:bg-brand-50 dark:hover:bg-brand-800/40"}>
                    <td className="td">{s.date}</td>
                    <td className="td">{WD_FULL[s.weekday] || ""}</td>
                    <td className="td">{s.startTime}–{s.endTime}</td>
                    <td className="td">{s.roomName}</td>
                    <td className="td">
                      {s.isCancelled ? "Đã hủy" : s.isHoliday ? "Nghỉ lễ" : s.isOnline ? "Online" : "Bình thường"}
                    </td>
                  </tr>
                ))}
                {(data.sessions || []).length === 0 && <tr><td className="td text-center text-stone-500" colSpan={5}>Tháng này không có buổi nào.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "tuition" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="card p-4"><p className="label">Học phí gộp tháng {month}</p><p className="text-lg font-bold">{fmt(data.tuitionGross)}</p></div>
            <div className="card p-4"><p className="label">Đã đóng (phân bổ)</p><p className="text-lg font-bold">{fmt(totals.allocated)}</p></div>
            <div className="card p-4"><p className="label">Còn nợ</p><p className="text-lg font-bold text-red-600">{fmt(totals.debt)}</p></div>
            <div className="card p-4"><p className="label">Tiền phòng tháng</p><p className="text-lg font-bold">{fmt(data.roomCost)}</p></div>
          </div>
          <form onSubmit={saveMonthPrice} className="card flex flex-wrap items-end gap-3 p-4">
            <div>
              <label className="label">Đặt giá tháng này ({month}) — đ/buổi</label>
              <input className="input w-48" type="number" min={0} step={5000} value={monthPriceInput} onChange={(e) => setMonthPriceInput(e.target.value)} placeholder={String(data.defaultTuitionPerSession)} />
            </div>
            <button className="btn-primary" disabled={mpSaving}>{mpSaving ? "Đang lưu…" : "Đặt giá tháng này"}</button>
            <p className="text-xs text-stone-500">
              {monthPrice != null ? `Giá riêng tháng ${month}: ${fmt(monthPrice)}/buổi.` : `Chưa có giá riêng — đang dùng học phí mặc định ${fmt(data.defaultTuitionPerSession)}/buổi.`}
              {" "}Để trống rồi lưu để xóa giá riêng. Chỉ áp dụng đúng một tháng; đổi học phí mặc định không làm đổi tháng đã đặt giá riêng.
            </p>
          </form>
          <p className="text-sm text-stone-500">
            Học phí tháng = buổi tính tiền × giá tháng − giảm giá. Buổi tính tiền là buổi trong [ngày bắt đầu, ngày nghỉ/bảo lưu] của học sinh, trừ buổi trung tâm hủy/lễ; học sinh vắng có phép/không phép vẫn tính tiền. Tiền đóng phân bổ FIFO vào tháng nợ cũ nhất trước.
            Xem thống kê đầy đủ tại <Link className="text-brand-700 underline" href="/tuition">Thống kê học phí</Link>.
          </p>
        </div>
      )}

      {tab === "settings" && (
        <form onSubmit={saveSettings} className="card space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label">Tên lớp *</label><input className="input" value={fName} onChange={(e) => setFName(e.target.value)} /></div>
            <div><label className="label">Môn</label>
              <select className="input" value={fSubject} onChange={(e) => setFSubject(e.target.value)}>
                <option>Toán</option><option>Văn</option><option>Anh văn</option>
              </select>
            </div>
            <div><label className="label">Khối</label><input className="input" type="number" min={6} max={12} value={fGrade} onChange={(e) => setFGrade(Number(e.target.value))} /></div>
            <div><label className="label">Loại hình</label>
              <select className="input" value={fType} onChange={(e) => setFType(e.target.value)}>
                <option value="Liên kết">Liên kết</option><option value="Tự mở">Tự mở</option>
              </select>
            </div>
            <div><label className="label">Học phí mặc định/buổi (đ)</label><input className="input" type="number" min={0} step={5000} value={fTuition} onChange={(e) => setFTuition(Number(e.target.value))} />
              <p className="mt-1 text-xs text-stone-500">Đổi giá này chỉ áp dụng từ tháng hiện tại trở đi; các tháng đã qua giữ giá cũ (khóa giá).</p>
            </div>
          </div>

          <div>
            <p className="label">Buổi học trong tuần (ngày bắt đầu → tự sinh buổi; sửa tại chỗ, giữ nguyên id buổi)</p>
            {fSlots.map((s, i) => (
              <div key={s.id ?? `new-${i}`} className="mb-2 flex flex-wrap items-center gap-2">
                <select className="input w-24" value={s.weekday} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, weekday: Number(e.target.value) } : x))}>
                  {WD.map((w, d) => <option key={d} value={d}>{w}</option>)}
                </select>
                <input className="input w-28" type="time" value={s.startTime} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, startTime: e.target.value } : x))} />
                <span>–</span>
                <input className="input w-28" type="time" value={s.endTime} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, endTime: e.target.value } : x))} />
                <select className="input w-44" value={s.roomId} onChange={(e) => setFSlots(fSlots.map((x, j) => j === i ? { ...x, roomId: Number(e.target.value) } : x))}>
                  <option value={0}>— Chọn phòng —</option>
                  {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({fmt(r.defaultPrice)})</option>)}
                </select>
                {fSlots.length > 1 && (
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setFSlots(fSlots.filter((_, j) => j !== i))}>Xóa buổi</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setFSlots([...fSlots, { weekday: 1, startTime: "17:30", endTime: "20:00", roomId: rooms[0]?.id ?? 0 }])}>+ Thêm buổi</button>
          </div>

          <div>
            <p className="label">Giáo viên — nhiều giáo viên, mỗi người một vai trò + lương/buổi riêng</p>
            {fTeachers.map((t, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <select className="input w-56" value={t.staffId} onChange={(e) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, staffId: Number(e.target.value) } : x))}>
                  <option value={0}>— Chọn nhân sự —</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                </select>
                <select className="input w-36" value={t.role} onChange={(e) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, role: e.target.value } : x))}>
                  <option>GV chính</option><option>GV phụ</option><option>Trợ giảng</option>
                </select>
                <input className="input w-40" type="number" min={0} step={25000} value={t.salaryPerSession} onChange={(e) => setFTeachers(fTeachers.map((x, j) => j === i ? { ...x, salaryPerSession: Number(e.target.value) } : x))} />
                {fTeachers.length > 1 && (
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setFTeachers(fTeachers.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setFTeachers([...fTeachers, { staffId: 0, role: "Trợ giảng", salaryPerSession: 375000 }])}>+ Thêm người</button>
          </div>

          <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Lưu thiết lập lớp"}</button>
          <p className="text-xs text-stone-500">Lưu ý: sửa lớp giữ nguyên id buổi học nên các lệnh hủy/đổi phòng đã tạo ở Nghiệm thu không bị mồ côi.</p>
        </form>
      )}
    </div>
  );
}
