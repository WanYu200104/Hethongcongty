"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, Select } from "@/components/ui";

export const dynamic = "force-dynamic";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const PAGE_SIZE = 8;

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

type SortKey = "name" | "grade" | "studentCount";
type SortState = { key: SortKey; dir: 1 | -1 } | null;

function initials(name?: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function csvCell(v: string | number): string {
  return `"${String(v).replace(/"/g, '""')}"`;
}

const TH =
  "whitespace-nowrap px-4 py-3 text-left text-[11.5px] font-semibold uppercase leading-4 tracking-[0.04em] text-[var(--text-secondary)]";
const TD = "whitespace-nowrap px-4 py-3 text-[13.5px] leading-5";

function ChevronSort({ active, dir }: { active: boolean; dir: 1 | -1 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3.5 w-3.5 shrink-0 transition-opacity duration-150 ${
        active ? "opacity-100" : "opacity-0 group-hover:opacity-50"
      }`}
      aria-hidden="true"
    >
      {active && dir === 1 ? <path d="M18 15l-6-6-6 6" /> : <path d="M6 9l6 6 6-6" />}
    </svg>
  );
}

export default function ClassesPage() {
  const router = useRouter();
  const [classes, setClasses] = useState<Klass[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [defaultTuition, setDefaultTuition] = useState(300000);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState<number | "">("");
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(1);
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

  /* Về trang 1 mỗi khi bộ lọc đổi. */
  useEffect(() => { setPage(1); }, [q, typeFilter, subjectFilter, gradeFilter]);

  const subjects = useMemo(
    () => Array.from(new Set(classes.map((c) => c.subject))).sort((a, b) => a.localeCompare(b, "vi")),
    [classes],
  );
  const grades = useMemo(
    () =>
      Array.from(new Set(classes.map((c) => Number(c.grade))))
        .filter((g) => Number.isFinite(g))
        .sort((a, b) => a - b),
    [classes],
  );
  const countAll = classes.length;
  const countTuMo = useMemo(() => classes.filter((c) => c.type === "Tự mở").length, [classes]);
  const countLienKet = countAll - countTuMo;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return classes.filter((c) => {
      if (typeFilter && c.type !== typeFilter) return false;
      if (subjectFilter && c.subject !== subjectFilter) return false;
      if (gradeFilter !== "" && Number(c.grade) !== gradeFilter) return false;
      if (needle) {
        const hay = `${c.name} ${c.subject} ${(c.teachers || []).map((t) => t.staffName || "").join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [classes, q, typeFilter, subjectFilter, gradeFilter]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const arr = [...filtered];
    const dir = sort.dir;
    if (sort.key === "name") arr.sort((a, b) => a.name.localeCompare(b.name, "vi") * dir);
    else if (sort.key === "grade") arr.sort((a, b) => (Number(a.grade) - Number(b.grade)) * dir);
    else arr.sort((a, b) => (a.studentCount - b.studentCount) * dir);
    return arr;
  }, [filtered, sort]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = sorted.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const end = Math.min(sorted.length, safePage * PAGE_SIZE);
  const pageItems = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const anyFilterActive = q !== "" || typeFilter !== "" || subjectFilter !== "" || gradeFilter !== "";

  function resetFilters() {
    setQ("");
    setTypeFilter("");
    setSubjectFilter("");
    setGradeFilter("");
    setPage(1);
  }

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev && prev.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 },
    );
  }

  function exportCSV() {
    const header = ["Lớp", "Môn", "Khối", "Giáo viên", "Trợ giảng", "Phòng", "Lịch học", "Sĩ số", "Loại hình", "Học phí/buổi"];
    const rows = sorted.map((c) => {
      const gvs = (c.teachers || []).filter((t) => t.role !== "Trợ giảng");
      const tas = (c.teachers || []).filter((t) => t.role === "Trợ giảng");
      const roomNames = Array.from(new Set((c.slots || []).map((s) => s.roomName || "").filter(Boolean)));
      const schedule = (c.slots || []).map((s) => `${WD[s.weekday]} ${s.startTime}–${s.endTime}`).join("; ");
      return [
        c.name,
        c.subject,
        String(c.grade),
        gvs.map((t) => `${t.staffName || ""}${t.role === "GV phụ" ? " (phụ)" : ""}`).join(", "),
        tas.map((t) => t.staffName || "").join(", "),
        roomNames.join(", "),
        schedule,
        String(c.studentCount),
        c.type,
        fmt(c.defaultTuitionPerSession),
      ];
    });
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "danh-sach-lop-hoc.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function cloneClass(c: Klass) {
    setName(`${c.name} (bản sao)`);
    setSubject(c.subject);
    setGrade(Number(c.grade) || 9);
    setType(c.type);
    setTuition(c.defaultTuitionPerSession);
    setSlots(
      (c.slots || []).map((s) => ({ weekday: s.weekday, startTime: s.startTime, endTime: s.endTime, roomId: s.roomId })),
    );
    setTeachers(
      (c.teachers || []).map((t) => ({ staffId: t.staffId, role: t.role, salaryPerSession: t.salaryPerSession })),
    );
    setErr("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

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

  const tabs = [
    { label: "Tất cả", count: countAll, value: "" },
    { label: "Tự mở", count: countTuMo, value: "Tự mở" },
    { label: "Liên kết", count: countLienKet, value: "Liên kết" },
  ];

  return (
    <div className="space-y-4">
      {/* ---------- Page header ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] text-[var(--text-primary)]">
            Danh sách lớp học
          </h1>
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[var(--bg-surface-hover)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--text-secondary)]">
            {loading ? "…" : `${countAll} lớp đang hoạt động`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCSV}
            disabled={loading || sorted.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-[13.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 active:scale-[0.985] disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3" />
            </svg>
            Xuất Excel
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 text-[13.5px] font-medium text-white shadow-[0_1px_2px_rgba(31,24,18,0.18),inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors duration-150 ease-out hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 active:scale-[0.985]"
          >
            {showForm ? "Đóng form" : "+ Tạo lớp mới"}
          </button>
        </div>
      </div>

      {/* ---------- Create form (giữ nguyên logic cũ) ---------- */}
      {showForm && (
        <form
          onSubmit={createClass}
          className="space-y-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"
        >
          <p className="text-[15px] font-semibold text-[var(--text-primary)]">Tạo lớp mới</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="label">Tên lớp *</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Toán 11B" />
            </div>
            <div>
              <label className="label">Môn</label>
              <Select
                value={subject}
                options={[
                  { value: "Toán", label: "Toán" },
                  { value: "Văn", label: "Văn" },
                  { value: "Anh văn", label: "Anh văn" },
                ]}
                onChange={(v) => setSubject(String(v))}
                ariaLabel="Chọn môn"
              />
            </div>
            <div>
              <label className="label">Khối</label>
              <input className="input" type="number" min={6} max={12} value={grade} onChange={(e) => setGrade(Number(e.target.value))} />
            </div>
            <div>
              <label className="label">Loại hình</label>
              <Select
                value={type}
                options={[
                  { value: "Liên kết", label: "Liên kết" },
                  { value: "Tự mở", label: "Tự mở" },
                ]}
                onChange={(v) => setType(v as "Tự mở" | "Liên kết")}
                ariaLabel="Chọn loại hình"
              />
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
                <Select
                  value={s.weekday}
                  options={WD.map((w, d) => ({ value: d, label: w }))}
                  onChange={(v) => setSlots(slots.map((x, j) => j === i ? { ...x, weekday: Number(v) } : x))}
                  ariaLabel="Chọn thứ"
                  className="w-24"
                />
                <input className="input w-28" type="time" value={s.startTime} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, startTime: e.target.value } : x))} />
                <span>–</span>
                <input className="input w-28" type="time" value={s.endTime} onChange={(e) => setSlots(slots.map((x, j) => j === i ? { ...x, endTime: e.target.value } : x))} />
                <Select
                  value={s.roomId}
                  options={[
                    { value: 0, label: "— Chọn phòng —" },
                    ...rooms.map((r) => ({ value: r.id, label: `${r.name} (${fmt(r.defaultPrice)})` })),
                  ]}
                  onChange={(v) => setSlots(slots.map((x, j) => j === i ? { ...x, roomId: Number(v) } : x))}
                  ariaLabel="Chọn phòng"
                  className="w-44"
                />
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
                <Select
                  value={t.staffId}
                  options={[
                    { value: 0, label: "— Chọn nhân sự —" },
                    ...staff.map((s) => ({ value: s.id, label: `${s.name} (${s.role})` })),
                  ]}
                  onChange={(v) => setTeachers(teachers.map((x, j) => j === i ? { ...x, staffId: Number(v) } : x))}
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
                  onChange={(v) => setTeachers(teachers.map((x, j) => j === i ? { ...x, role: String(v) } : x))}
                  ariaLabel="Chọn vai trò"
                  className="w-36"
                />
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

      {/* ---------- Filter toolbar ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-0.5">
          {tabs.map((t) => {
            const active = typeFilter === t.value;
            return (
              <button
                key={t.label}
                type="button"
                onClick={() => setTypeFilter(t.value)}
                aria-pressed={active}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 ${
                  active
                    ? "bg-[var(--bg-surface-active)] font-medium text-[var(--text-primary)] shadow-[0_1px_2px_rgba(31,24,18,0.06)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
                <span className={active ? "text-[12px] text-[var(--text-secondary)]" : "text-[12px] text-[var(--text-tertiary)]"}>
                  ({t.count})
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-[260px]">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên lớp, môn, giáo viên..."
              aria-label="Tìm tên lớp, môn, giáo viên"
              className="h-9 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] pl-8 pr-8 text-[13.5px] text-[var(--text-primary)] outline-none transition-colors duration-150 ease-out placeholder:text-[var(--text-tertiary)] hover:border-[var(--border-focus)] focus:border-[var(--border-focus)] focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Xóa tìm kiếm"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-tertiary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                ×
              </button>
            )}
          </div>
          <Select
            value={subjectFilter}
            options={[
              { value: "", label: "Tất cả môn" },
              ...subjects.map((s) => ({ value: s, label: s })),
            ]}
            onChange={(v) => setSubjectFilter(String(v))}
            buttonContent={subjectFilter ? `Môn: ${subjectFilter}` : "Môn học"}
            activeDot={subjectFilter !== ""}
            ariaLabel="Lọc theo môn học"
            className="w-40"
          />
          <Select
            value={gradeFilter}
            options={[
              { value: "", label: "Tất cả khối" },
              ...grades.map((g) => ({ value: g, label: `Khối ${g}` })),
            ]}
            onChange={(v) => setGradeFilter(v === "" ? "" : Number(v))}
            buttonContent={gradeFilter !== "" ? `Khối ${gradeFilter}` : "Khối"}
            activeDot={gradeFilter !== ""}
            ariaLabel="Lọc theo khối"
            className="w-36"
          />
          {anyFilterActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="whitespace-nowrap text-[13px] font-medium text-[var(--accent-text)] transition-colors duration-150 ease-out hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {err && classes.length === 0 && !loading ? (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center">
          <p className="text-sm text-red-600">{err}</p>
          <button
            type="button"
            onClick={load}
            className="mt-3 inline-flex h-9 items-center rounded-lg bg-[var(--accent)] px-3.5 text-[13.5px] font-medium text-white transition-colors duration-150 ease-out hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
          >
            Tải lại
          </button>
        </div>
      ) : loading ? (
        <div className="overflow-hidden rounded-xl border border-[rgba(45,34,24,0.1)] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(31,24,18,0.03)]">
          <div className="flex items-center gap-4 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="skeleton h-4 w-32" />
            <div className="skeleton h-4 w-16" />
            <div className="skeleton h-4 w-10" />
            <div className="skeleton h-4 w-36" />
            <div className="skeleton ml-auto h-4 w-20" />
          </div>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-[var(--border-subtle)] px-4 py-3 last:border-b-0">
              <div className="skeleton h-4 w-36" />
              <div className="skeleton h-4 w-16" />
              <div className="skeleton h-4 w-10" />
              <div className="skeleton h-4 w-40" />
              <div className="skeleton h-4 w-24" />
              <div className="skeleton h-4 w-20" />
              <div className="skeleton h-4 w-32" />
              <div className="skeleton ml-auto h-4 w-10" />
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[rgba(45,34,24,0.1)] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(31,24,18,0.03)]">
          {pageItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">Không tìm thấy lớp nào</p>
              <p className="mt-1 text-[13px] text-[var(--text-tertiary)]">
                Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.
              </p>
              {anyFilterActive ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex h-9 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-[13.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                >
                  Xóa bộ lọc
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowForm(true)}
                  className="mt-4 inline-flex h-9 items-center rounded-lg bg-[var(--accent)] px-3.5 text-[13.5px] font-medium text-white transition-colors duration-150 ease-out hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                >
                  + Tạo lớp mới
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className={`${TH} sticky left-0 z-10 bg-[var(--bg-surface)] shadow-[1px_0_0_0_var(--border-subtle)]`}>
                      <button
                        type="button"
                        onClick={() => toggleSort("name")}
                        className="group inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                      >
                        Lớp
                        <ChevronSort active={sort?.key === "name"} dir={sort?.key === "name" ? sort.dir : 1} />
                      </button>
                    </th>
                    <th className={`${TH} min-w-[100px]`}>Môn</th>
                    <th className={`${TH} w-[72px] text-center`}>
                      <button
                        type="button"
                        onClick={() => toggleSort("grade")}
                        className="group inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                      >
                        Khối
                        <ChevronSort active={sort?.key === "grade"} dir={sort?.key === "grade" ? sort.dir : 1} />
                      </button>
                    </th>
                    <th className={`${TH} min-w-[165px]`}>Giáo viên</th>
                    <th className={`${TH} min-w-[155px]`}>Trợ giảng</th>
                    <th className={`${TH} min-w-[105px]`}>Phòng</th>
                    <th className={`${TH} min-w-[155px]`}>Lịch học</th>
                    <th className={`${TH} w-[90px] text-right`}>
                      <button
                        type="button"
                        onClick={() => toggleSort("studentCount")}
                        className="group ml-auto inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                      >
                        Sĩ số
                        <ChevronSort active={sort?.key === "studentCount"} dir={sort?.key === "studentCount" ? sort.dir : 1} />
                      </button>
                    </th>
                    <th className={`${TH} w-[115px]`}>Loại hình</th>
                    <th className={`${TH} w-[84px] text-right`}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((c, rowIdx) => {
                    const gvs = (c.teachers || []).filter((t) => t.role !== "Trợ giảng");
                    const tas = (c.teachers || []).filter((t) => t.role === "Trợ giảng");
                    const roomNames = Array.from(new Set((c.slots || []).map((s) => s.roomName || "").filter(Boolean)));
                    const isOpen = c.type === "Tự mở";
                    return (
                      <tr
                        key={c.id}
                        onClick={() => router.push(`/classes/${c.id}`)}
                        className="group cursor-pointer border-b border-[var(--border-subtle)] transition-colors duration-150 ease-out last:border-b-0 hover:bg-[var(--row-hover)]"
                      >
                        <td className={`${TD} sticky left-0 z-10 min-w-[180px] bg-[var(--bg-surface)] font-medium shadow-[1px_0_0_0_var(--border-subtle)] group-hover:bg-[var(--row-hover)]`}>
                          <Link
                            href={`/classes/${c.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-medium text-[var(--text-primary)] transition-colors duration-150 ease-out hover:text-[var(--accent-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                          >
                            {c.name}
                          </Link>
                        </td>
                        <td className={`${TD} text-[var(--text-secondary)]`}>{c.subject}</td>
                        <td className={`${TD} text-center tabular-nums`}>
                          <span className="inline-flex items-center justify-center rounded-md bg-[var(--bg-chip)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--chip-text)]">
                            {c.grade}
                          </span>
                        </td>
                        <td className={TD}>
                          {gvs.length > 0 ? (
                            <span className="inline-flex items-center gap-2">
                              <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--bg-chip)] text-[10px] font-semibold text-[var(--chip-text)]">
                                {initials(gvs[0].staffName)}
                              </span>
                              <span className="text-[var(--text-primary)]">
                                {gvs.map((t) => `${t.staffName || ""}${t.role === "GV phụ" ? " (phụ)" : ""}`).join(", ")}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[var(--text-tertiary)]">—</span>
                          )}
                        </td>
                        <td className={TD}>
                          {tas.length > 0 ? (
                            <span className="text-[var(--text-secondary)]">
                              {tas.map((t) => t.staffName).join(", ")}
                            </span>
                          ) : (
                            <span className="text-[var(--text-tertiary)]">Chưa phân công</span>
                          )}
                        </td>
                        <td className={TD}>
                          {roomNames.length > 0 ? (
                            <span className="text-[var(--text-secondary)]">{roomNames.join(", ")}</span>
                          ) : (
                            <span className="text-[var(--text-tertiary)]">—</span>
                          )}
                        </td>
                        <td className={`${TD} tabular-nums`}>
                          {(c.slots || []).length > 0 ? (
                            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                              {(c.slots || []).map((s, i) => (
                                <span key={i} className="inline-flex items-center whitespace-nowrap">
                                  <span className="mr-1.5 rounded bg-[var(--bg-chip)] px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--chip-text)]">
                                    {WD[s.weekday]}
                                  </span>
                                  <span className="text-[var(--text-primary)]">
                                    {s.startTime}–{s.endTime}
                                  </span>
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="text-[var(--text-tertiary)]">—</span>
                          )}
                        </td>
                        <td className={`${TD} text-right font-medium tabular-nums text-[var(--text-primary)]`}>
                          {c.studentCount}
                          <span className="ml-1 font-normal text-[var(--text-tertiary)]">HS</span>
                        </td>
                        <td className={TD}>
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${
                              isOpen
                                ? "border-[var(--badge-open-border)] bg-[var(--badge-open-bg)] text-[var(--badge-open-text)]"
                                : "border-[var(--badge-linked-border)] bg-[var(--badge-linked-bg)] text-[var(--badge-linked-text)]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                isOpen ? "bg-[var(--badge-open-dot)]" : "bg-[var(--badge-linked-dot)]"
                              }`}
                              aria-hidden="true"
                            />
                            {c.type}
                          </span>
                        </td>
                        <td
                          className={`${TD} text-right`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="inline-flex items-center gap-0.5 opacity-35 transition-opacity duration-150 ease-out group-hover:opacity-100 focus-within:opacity-100">
                            <Link
                              href="/attendance"
                              title="Điểm danh"
                              aria-label={`Điểm danh lớp ${c.name}`}
                              onClick={(e) => e.stopPropagation()}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30"
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true">
                                <path d="M9 11l3 3L22 4 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                              </svg>
                            </Link>
                            <Menu
                              ariaLabel={`Thao tác với lớp ${c.name}`}
                              dropUp={rowIdx >= pageItems.length - 2}
                              items={[
                                { label: "Xem chi tiết", onClick: () => router.push(`/classes/${c.id}`) },
                                { label: "Chỉnh sửa", onClick: () => router.push(`/classes/${c.id}`) },
                                { label: "Nhân bản lớp", onClick: () => cloneClass(c) },
                              ]}
                            >
                              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                                <circle cx="5" cy="12" r="1.6" />
                                <circle cx="12" cy="12" r="1.6" />
                                <circle cx="19" cy="12" r="1.6" />
                              </svg>
                            </Menu>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {/* ---------- Table footer ---------- */}
          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--footer-bg)] px-4 py-2.5 text-[12.5px] text-[var(--text-secondary)]">
            <p>
              Hiển thị {start}–{end} trong tổng số {sorted.length} lớp
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage <= 1}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Trước
              </button>
              <span className="px-1.5 tabular-nums">
                {safePage}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= totalPages}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6e4f35]/30 disabled:opacity-40"
              >
                Sau
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
