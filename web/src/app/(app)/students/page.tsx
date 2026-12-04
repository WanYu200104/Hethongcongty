"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { EmptyState, Select } from "@/components/ui";
import {
  DataTable,
  FilterBar,
  PageHeader,
  StatusDot,
  TableSkeleton,
  TD,
  TH,
  THead,
  TR,
} from "@/components/primitives";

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

function statusTone(status: string): "positive" | "warning" | "danger" | "neutral" {
  if (status === "Đang học") return "positive";
  if (status === "Bảo lưu") return "warning";
  if (status === "Đã nghỉ") return "neutral";
  return "neutral";
}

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
  const searchRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    <div className="space-y-6">
      <PageHeader
        title="Học sinh"
        actions={
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Đóng form" : "Tạo học sinh mới"}
          </button>
        }
      />

      {showForm && (
        <form onSubmit={createStudent} className="card space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="label">Họ tên *</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label className="label">Mã HS (để trống để tự sinh HS-0001…)</label><input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="HS-0001" /></div>
            <div><label className="label">Trường</label><input className="input" value={school} onChange={(e) => setSchool(e.target.value)} /></div>
            <div><label className="label">SĐT học sinh</label><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            <div><label className="label">Họ tên phụ huynh</label><input className="input" value={parentName} onChange={(e) => setParentName(e.target.value)} /></div>
            <div><label className="label">SĐT phụ huynh</label><input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} /></div>
            <div><label className="label">Địa chỉ</label><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
            <div>
              <label className="label">Tình trạng</label>
              <Select
                value={st}
                options={["Đang học", "Bảo lưu", "Đã nghỉ"].map((s) => ({ value: s, label: s }))}
                onChange={(v) => setSt(String(v))}
                ariaLabel="Tình trạng học sinh mới"
              />
            </div>
          </div>
          {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--ink-muted)]">Sau khi tạo, ghi danh vào lớp ở hồ sơ học sinh (chọn lớp + ngày bắt đầu học).</p>
            <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Tạo học sinh"}</button>
          </div>
        </form>
      )}

      <FilterBar>
        <div className="relative w-[320px] max-w-full">
          <input ref={searchRef} className="input pr-10" placeholder="Tìm theo tên / mã HS..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm theo tên hoặc mã học sinh" />
          {!q && (
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-[var(--border-default)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[11px] leading-none text-[var(--ink-muted)]">
              /
            </kbd>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="w-[220px]">
            <Select
              value={classId}
              options={[{ value: "", label: "Tất cả lớp" }, ...classes.map((c) => ({ value: String(c.id), label: c.name }))]}
              onChange={(v) => setClassId(String(v))}
              ariaLabel="Lọc theo lớp"
            />
          </div>
          <div className="w-[180px]">
            <Select
              value={status}
              options={[{ value: "", label: "Tất cả trạng thái" }, ...["Đang học", "Bảo lưu", "Đã nghỉ"].map((s) => ({ value: s, label: s }))]}
              onChange={(v) => setStatus(String(v))}
              ariaLabel="Lọc theo trạng thái"
            />
          </div>
        </div>
      </FilterBar>

      {loading ? (
        <TableSkeleton columns={[{ width: "w-16" }, { width: "w-1/4" }, { width: "w-1/6" }, { width: "w-1/4" }, { width: "w-1/6" }, { width: "w-24" }]} />
      ) : err && students.length === 0 ? (
        <p className="text-sm text-[var(--danger)]">{err}</p>
      ) : students.length === 0 ? (
        <EmptyState title="Không có học sinh nào." hint={q || classId || status ? "Thử đổi từ khóa tìm kiếm." : undefined} />
      ) : (
        <div className="card overflow-hidden">
        <DataTable>
          <THead>
            <TR>
              <TH>Mã HS</TH>
              <TH>Họ tên</TH>
              <TH>Trường</TH>
              <TH>Phụ huynh</TH>
              <TH>Lớp đang học</TH>
              <TH>Tình trạng</TH>
            </TR>
          </THead>
          <tbody>
            {students.map((s) => (
              <TR key={s.id}>
                <TD className="tabular-nums">{s.code}</TD>
                <TD>
                  <Link className="font-medium text-[var(--ink-primary)] hover:underline" href={`/students/${s.id}`}>{s.name}</Link>
                  {s.phone && <div className="text-[13px] tabular-nums text-[var(--ink-muted)]">{s.phone}</div>}
                </TD>
                <TD>{s.school || "—"}</TD>
                <TD>
                  <div>{s.parentName || "—"}</div>
                  {s.parentPhone && <div className="text-[13px] tabular-nums text-[var(--ink-muted)]">{s.parentPhone}</div>}
                </TD>
                <TD>{(s.enrollments || []).map((e) => e.className).join(", ") || "—"}</TD>
                <TD>
                  <span className="inline-flex items-center gap-2">
                    <StatusDot tone={statusTone(s.status)} />
                    {s.status}
                  </span>
                </TD>
              </TR>
            ))}
          </tbody>
        </DataTable>
        </div>
      )}
      <p className="text-xs tabular-nums text-[var(--ink-muted)]">Tổng: {students.length} học sinh. Bấm vào tên để mở hồ sơ (học phí, đóng tiền, hoàn phí, chuyển học phí, điểm danh).</p>
    </div>
  );
}
