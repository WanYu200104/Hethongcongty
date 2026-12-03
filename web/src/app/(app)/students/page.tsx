"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export const dynamic = "force-dynamic";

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

type EnrollmentLite = { id: number; classId: number; className: string };
type Student = {
  id: number; code: string; name: string; school: string; phone: string;
  parentName: string; parentPhone: string; status: string; enrollments: EnrollmentLite[];
};
type Klass = { id: number; name: string };

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Klass[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [school, setSchool] = useState("");
  const [phone, setPhone] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [address, setAddress] = useState("");
  const [st, setSt] = useState("Đang học");

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (classId) params.set("classId", classId);
      if (status) params.set("status", status);
      const [list, cls] = await Promise.all([
        api<Student[]>(`/api/students?${params.toString()}`),
        api<Klass[]>("/api/classes").catch(() => [] as Klass[]),
      ]);
      setStudents(list);
      setClasses(cls);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được danh sách học sinh");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, classId, status]);

  async function createStudent(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!name.trim()) { setErr("Nhập họ tên học sinh."); return; }
    setSaving(true);
    try {
      const created = await api<Student>("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), code: code.trim() || undefined,
          school, phone, parentName, parentPhone, address, status: st,
        }),
      });
      setShowForm(false);
      setName(""); setCode(""); setSchool(""); setPhone("");
      setParentName(""); setParentPhone(""); setAddress("");
      await load();
      if (created?.id) window.location.href = `/students/${created.id}`;
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không tạo được học sinh");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Danh sách học sinh</h1>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Đóng form" : "+ Tạo học sinh mới"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createStudent} className="card space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="label">Họ tên *</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label className="label">Mã HS (để trống để tự sinh HS-0001…)</label><input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="HS-0001" /></div>
            <div><label className="label">Trường</label><input className="input" value={school} onChange={(e) => setSchool(e.target.value)} /></div>
            <div><label className="label">SĐT học sinh</label><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <div><label className="label">Họ tên phụ huynh</label><input className="input" value={parentName} onChange={(e) => setParentName(e.target.value)} /></div>
            <div><label className="label">SĐT phụ huynh</label><input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} /></div>
            <div><label className="label">Địa chỉ</label><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
            <div><label className="label">Tình trạng</label>
              <select className="input" value={st} onChange={(e) => setSt(e.target.value)}>
                <option>Đang học</option><option>Bảo lưu</option><option>Đã nghỉ</option>
              </select>
            </div>
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Tạo học sinh"}</button>
          <p className="text-xs text-stone-500">Sau khi tạo, ghi danh vào lớp ở hồ sơ học sinh (chọn lớp + ngày bắt đầu học).</p>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Tìm theo tên / mã HS…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-[220px]" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Tất cả lớp</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input max-w-[180px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tất cả trạng thái</option>
          <option>Đang học</option><option>Bảo lưu</option><option>Đã nghỉ</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-stone-500">Đang tải…</p>
      ) : err && students.length === 0 ? (
        <p className="text-sm text-red-600">{err}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse">
            <thead>
              <tr>
                <th className="th">Mã HS</th><th className="th">Họ tên</th><th className="th">Trường</th>
                <th className="th">SĐT</th><th className="th">Phụ huynh</th><th className="th">Lớp đang học</th><th className="th">Tình trạng</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-brand-50 dark:hover:bg-brand-800/40">
                  <td className="td">{s.code}</td>
                  <td className="td font-medium"><Link className="text-brand-700 underline dark:text-brand-300" href={`/students/${s.id}`}>{s.name}</Link></td>
                  <td className="td">{s.school || "—"}</td>
                  <td className="td">{s.phone || "—"}</td>
                  <td className="td">{s.parentName ? `${s.parentName}${s.parentPhone ? ` (${s.parentPhone})` : ""}` : "—"}</td>
                  <td className="td">{(s.enrollments || []).map((e) => e.className).join(", ") || "—"}</td>
                  <td className="td">{s.status}</td>
                </tr>
              ))}
              {students.length === 0 && <tr><td className="td text-center text-stone-500" colSpan={7}>Không có học sinh nào.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-stone-500">Tổng: {students.length} học sinh. Bấm vào tên để mở hồ sơ (học phí, đóng tiền, hoàn phí, chuyển học phí, điểm danh).</p>
    </div>
  );
}
