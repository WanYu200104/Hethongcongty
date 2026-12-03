"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export const dynamic = "force-dynamic";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function fmt(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("vi-VN") + "đ";
}

async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...opts });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.error || `Lỗi ${res.status}`);
  return j.data as T;
}

type Slot = { id?: number; weekday: number; startTime: string; endTime: string; roomId: number; roomName?: string };
type Teacher = { staffId: number; staffName?: string; role: string; salaryPerSession: number };
type Klass = {
  id: number; name: string; subject: string; grade: number | string;
  type: "Tự mở" | "Liên kết"; defaultTuitionPerSession: number;
  slots: Slot[]; teachers: Teacher[]; studentCount: number;
};
type Room = { id: number; name: string; gridLabel: string; defaultPrice: number };
type Staff = { id: number; name: string; role: string };

export default function ClassesPage() {
  const [classes, setClasses] = useState<Klass[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [defaultTuition, setDefaultTuition] = useState(300000);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [subject, setSubject] = useState("Toán");
  const [grade, setGrade] = useState(9);
  const [type, setType] = useState<"Tự mở" | "Liên kết">("Liên kết");
  const [tuition, setTuition] = useState(300000);
  const [slots, setSlots] = useState<Slot[]>([{ weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }]);
  const [teachers, setTeachers] = useState<Teacher[]>([{ staffId: 0, role: "GV chính", salaryPerSession: 2000000 }]);

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const [cls, rms, stf] = await Promise.all([
        api<Klass[]>("/api/classes"),
        api<Room[]>("/api/rooms").catch(() => [] as Room[]),
        api<Staff[]>("/api/staff").catch(() => [] as Staff[]),
      ]);
      setClasses(cls);
      setRooms(rms);
      setStaff(stf);
      try {
        const s = await api<Record<string, string>>("/api/settings");
        const v = Number(s?.defaultTuition);
        if (Number.isFinite(v) && v > 0) { setDefaultTuition(v); setTuition(v); }
      } catch { /* settings chết thì giữ 300.000đ mặc định */ }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được danh sách lớp");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = classes.filter((c) => {
    if (typeFilter && c.type !== typeFilter) return false;
    if (q && !`${c.name} ${c.subject}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  async function createClass(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!name.trim()) { setErr("Nhập tên lớp."); return; }
    const validSlots = slots.filter((s) => s.roomId > 0);
    if (validSlots.length === 0) { setErr("Chọn phòng cho ít nhất một buổi học."); return; }
    const validTeachers = teachers.filter((t) => t.staffId > 0);
    if (validTeachers.length === 0) { setErr("Chọn ít nhất một giáo viên."); return; }
    setSaving(true);
    try {
      await api("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), subject, grade: Number(grade), type,
          defaultTuitionPerSession: Number(tuition),
          slots: validSlots.map(({ weekday, startTime, endTime, roomId }) => ({ weekday, startTime, endTime, roomId })),
          teachers: validTeachers,
        }),
      });
      setShowForm(false);
      setName("");
      setSlots([{ weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }]);
      setTeachers([{ staffId: 0, role: "GV chính", salaryPerSession: 2000000 }]);
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không tạo được lớp");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Danh sách lớp học</h1>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Đóng form" : "+ Tạo lớp mới"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createClass} className="card space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Tên lớp *</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Toán 11B" />
            </div>
            <div>
              <label className="label">Môn</label>
              <select className="input" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option>Toán</option><option>Văn</option><option>Anh văn</option>
              </select>
            </div>
            <div>
              <label className="label">Khối</label>
              <input className="input" type="number" min={6} max={12} value={grade} onChange={(e) => setGrade(Number(e.target.value))} />
            </div>
            <div>
              <label className="label">Loại hình</label>
              <select className="input" value={type} onChange={(e) => setType(e.target.value as "Tự mở" | "Liên kết")}>
                <option value="Liên kết">Liên kết</option>
                <option value="Tự mở">Tự mở</option>
              </select>
            </div>
            <div>
              <label className="label">Học phí/buổi (đ)</label>
              <input className="input" type="number" min={0} step={5000} value={tuition} onChange={(e) => setTuition(Number(e.target.value))} />
              <p className="mt-1 text-xs text-stone-500">Mặc định từ Cài đặt: {fmt(defaultTuition)}</p>
            </div>
          </div>

          <div>
            <p className="label">Buổi học trong tuần</p>
            {slots.map((s, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <select className="input w-24" value={s.weekday} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, weekday: Number(e.target.value) } : x))}>
                  {WD.map((w, d) => <option key={d} value={d}>{w}</option>)}
                </select>
                <input className="input w-28" type="time" value={s.startTime} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, startTime: e.target.value } : x))} />
                <span>–</span>
                <input className="input w-28" type="time" value={s.endTime} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, endTime: e.target.value } : x))} />
                <select className="input w-44" value={s.roomId} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, roomId: Number(e.target.value) } : x))}>
                  <option value={0}>— Chọn phòng —</option>
                  {rooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({fmt(r.defaultPrice)})</option>)}
                </select>
                {slots.length > 1 && (
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setSlots([...slots, { weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }])}>+ Thêm buổi</button>
          </div>

          <div>
            <p className="label">Giáo viên / trợ giảng (mỗi người một vai trò + lương/buổi riêng)</p>
            {teachers.map((t, i) => (
              <div key={i} className="mb-2 flex flex-wrap items-center gap-2">
                <select className="input w-56" value={t.staffId} onChange={(e) => setTeachers(teachers.map((x, j) => j === i ? { ...x, staffId: Number(e.target.value) } : x))}>
                  <option value={0}>— Chọn nhân sự —</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                </select>
                <select className="input w-36" value={t.role} onChange={(e) => setTeachers(teachers.map((x, j) => j === i ? { ...x, role: e.target.value } : x))}>
                  <option>GV chính</option><option>GV phụ</option><option>Trợ giảng</option>
                </select>
                <input className="input w-40" type="number" min={0} step={25000} value={t.salaryPerSession} onChange={(e) => setTeachers(teachers.map((x, j) => j === i ? { ...x, salaryPerSession: Number(e.target.value) } : x))} placeholder="Lương/buổi" />
                {teachers.length > 1 && (
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setTeachers(teachers.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setTeachers([...teachers, { staffId: 0, role: "Trợ giảng", salaryPerSession: 375000 }])}>+ Thêm người</button>
          </div>

          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Tạo lớp"}</button>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Tìm theo tên lớp, môn…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-[180px]" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">Tất cả loại hình</option>
          <option value="Tự mở">Tự mở</option>
          <option value="Liên kết">Liên kết</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-stone-500">Đang tải…</p>
      ) : err && classes.length === 0 ? (
        <p className="text-sm text-red-600">{err}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className="th">Lớp</th>
                <th className="th">Môn</th>
                <th className="th">Khối</th>
                <th className="th">Giáo viên</th>
                <th className="th">Trợ giảng</th>
                <th className="th">Phòng</th>
                <th className="th">Thứ + giờ</th>
                <th className="th text-right">Sĩ số</th>
                <th className="th">Loại hình</th>
                <th className="th text-right">Học phí/buổi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const gvs = (c.teachers || []).filter((t) => t.role !== "Trợ giảng");
                const tas = (c.teachers || []).filter((t) => t.role === "Trợ giảng");
                const roomNames = Array.from(new Set((c.slots || []).map((s) => s.roomName || "").filter(Boolean)));
                return (
                  <tr key={c.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/40">
                    <td className="td font-medium"><Link className="text-brand-700 underline dark:text-brand-300" href={`/classes/${c.id}`}>{c.name}</Link></td>
                    <td className="td">{c.subject}</td>
                    <td className="td">{c.grade}</td>
                    <td className="td">{gvs.map((t) => `${t.staffName}${t.role === "GV phụ" ? " (phụ)" : ""}`).join(", ") || "—"}</td>
                    <td className="td">{tas.map((t) => t.staffName).join(", ") || "—"}</td>
                    <td className="td">{roomNames.join(", ") || "—"}</td>
                    <td className="td">{(c.slots || []).map((s) => `${WD[s.weekday]} ${s.startTime}–${s.endTime}`).join("; ") || "—"}</td>
                    <td className="td text-right">{c.studentCount}</td>
                    <td className="td"><span className={`rounded-full px-2 py-0.5 text-xs ${c.type === "Tự mở" ? "bg-brand-200 text-brand-800 dark:bg-brand-700 dark:text-brand-100" : "bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-200"}`}>{c.type}</span></td>
                    <td className="td text-right">{fmt(c.defaultTuitionPerSession)}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td className="td text-center text-stone-500" colSpan={10}>Không có lớp nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-stone-500">Tổng: {filtered.length} lớp. Học phí hiển thị là học phí/buổi mặc định của lớp; giá từng tháng có thể khác (xem “Đặt giá tháng này” trong chi tiết lớp).</p>
    </div>
  );
}
