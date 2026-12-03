"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EmptyState, Menu, Pagination, Select } from "@/components/ui";
import {
  DataTable,
  FilterBar,
  PageHeader,
  SlideOverDrawer,
  SlidingTabs,
  StatusDot,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const PAGE_SIZE = 8;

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
type Klass = {
  id: number; name: string; subject: string; grade: number | string;
  type: "Tự mở" | "Liên kết"; defaultTuitionPerSession: number;
  slots: Slot[]; teachers: Teacher[]; studentCount: number;
};
type Room = { id: number; name: string; gridLabel: string; defaultPrice: number };
type Staff = { id: number; name: string; role: string };
type DetailStudent = { enrollmentId: number; studentId: number; code: string; name: string; status: string };
type ClassDetailMini = {
  id: number; name: string; subject: string; grade: number; type: string;
  defaultTuitionPerSession: number; slots: Slot[]; teachers: Teacher[];
  students: DetailStudent[]; sessionsHeld: number; sessionsCancelled: number;
};

type SortKey = "name" | "grade" | "studentCount";
type SortState = { key: SortKey; dir: 1 | -1 } | null;

function csvCell(v: string | number): string {
  return `"${String(v).replace(/"/g, '""')}"`;
}

function SortChevron({ active, dir }: { active: boolean; dir: 1 | -1 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3 w-3 shrink-0 ${active ? "text-[var(--ink-secondary)]" : "opacity-40"}`}
      aria-hidden="true"
    >
      {active && dir === -1 ? <path d="M6 9l6 6 6-6" /> : active && dir === 1 ? <path d="M18 15l-6-6-6 6" /> : (
        <>
          <path d="M8 9l4-4 4 4" />
          <path d="M8 15l4 4 4-4" />
        </>
      )}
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
  const [drawerClass, setDrawerClass] = useState<Klass | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<ClassDetailMini | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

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

  /* "/" focus ô tìm kiếm. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function openDrawer(c: Klass) {
    setDrawerClass(c);
    setDrawerDetail(null);
    setDrawerLoading(true);
    try {
      const d = await api<ClassDetailMini>(`/api/classes/${c.id}?month=${curMonth()}`);
      setDrawerDetail(d);
    } catch {
      setDrawerDetail(null);
    } finally {
      setDrawerLoading(false);
    }
  }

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

  const drawerStudents = drawerDetail?.students ?? [];
  const drawerPreview = drawerStudents.slice(0, 8);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Danh sách lớp học"
        info={
          <span className="whitespace-nowrap text-[13px] text-[var(--ink-muted)]">
            {loading ? "…" : `${countAll} lớp đang hoạt động`}
          </span>
        }
        actions={
          <>
            <button type="button" onClick={exportCSV} disabled={loading || sorted.length === 0} className="btn-ghost">
              Xuất Excel
            </button>
            <button type="button" onClick={() => setShowForm((v) => !v)} className="btn-primary">
              {showForm ? "Đóng form" : "+ Tạo lớp mới"}
            </button>
          </>
        }
      />

      {/* ---------- Create form ---------- */}
      {showForm && (
        <form
          onSubmit={createClass}
          className="space-y-4 border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4"
        >
          <p className="text-[15px] font-semibold text-[var(--ink-primary)]">Tạo lớp mới</p>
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
              <p className="mt-1 text-xs text-[var(--ink-muted)]">Mặc định từ Cài đặt: {fmt(defaultTuition)}</p>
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
                <span className="text-[var(--ink-muted)]">–</span>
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

          {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
          <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Tạo lớp"}</button>
        </form>
      )}

      <SlidingTabs
        tabs={[
          { id: "", label: "Tất cả", count: countAll },
          { id: "Tự mở", label: "Tự mở", count: countTuMo },
          { id: "Liên kết", label: "Liên kết", count: countLienKet },
        ]}
        activeId={typeFilter}
        onChange={(id) => setTypeFilter(id)}
      />

      <FilterBar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="relative w-[260px] max-w-full">
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên lớp, môn, giáo viên…  ( / )"
              aria-label="Tìm tên lớp, môn, giáo viên"
              className="input pl-3 pr-8"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Xóa tìm kiếm"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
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
              className="whitespace-nowrap text-[13px] font-medium text-[var(--ink-secondary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </FilterBar>

      {err && classes.length === 0 && !loading ? (
        <EmptyState
          title={err}
          action={
            <button type="button" onClick={load} className="btn-primary">
              Tải lại
            </button>
          }
        />
      ) : loading ? (
        <TableSkeleton
          columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-16" }, { width: "w-24" }, { width: "w-10" }]}
          rows={8}
        />
      ) : pageItems.length === 0 ? (
        <EmptyState
          title="Không tìm thấy lớp nào"
          hint="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc."
          action={
            anyFilterActive ? (
              <button type="button" onClick={resetFilters} className="btn-ghost">
                Xóa bộ lọc
              </button>
            ) : (
              <button type="button" onClick={() => setShowForm(true)} className="btn-primary">
                + Tạo lớp mới
              </button>
            )
          }
        />
      ) : (
        <>
          <DataTable>
            <THead>
              <TR>
                <TH>
                  <span className="inline-flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
                    >
                      Lớp học
                      <SortChevron active={sort?.key === "name"} dir={sort?.key === "name" ? sort.dir : 1} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSort("grade")}
                      className="inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
                    >
                      Khối
                      <SortChevron active={sort?.key === "grade"} dir={sort?.key === "grade" ? sort.dir : 1} />
                    </button>
                  </span>
                </TH>
                <TH>Giảng dạy</TH>
                <TH>Lịch &amp; phòng</TH>
                <TH align="right" sortable sorted={sort?.key === "studentCount" ? (sort.dir === 1 ? "asc" : "desc") : undefined} onSort={() => toggleSort("studentCount")}>
                  Sĩ số
                </TH>
                <TH>Loại hình</TH>
                <TH align="right">Hành động</TH>
              </TR>
            </THead>
            <tbody>
              {pageItems.map((c, rowIdx) => {
                const gvs = (c.teachers || []).filter((t) => t.role !== "Trợ giảng");
                const tas = (c.teachers || []).filter((t) => t.role === "Trợ giảng");
                const roomNames = Array.from(new Set((c.slots || []).map((s) => s.roomName || "").filter(Boolean)));
                const isOpen = c.type === "Tự mở";
                const schedule = (c.slots || []).map((s) => `${WD[s.weekday]}, ${s.startTime}–${s.endTime}`).join("; ");
                return (
                  <TR key={c.id} onClick={() => openDrawer(c)}>
                    <TD>
                      <div className="font-medium text-[var(--ink-primary)]">{c.name}</div>
                      <div className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
                        {c.subject} · Khối {c.grade}
                      </div>
                    </TD>
                    <TD>
                      <div className="text-[var(--ink-primary)]">
                        {gvs.length > 0
                          ? gvs.map((t) => `${t.staffName || ""}${t.role === "GV phụ" ? " (phụ)" : ""}`).join(", ")
                          : "—"}
                      </div>
                      {tas.length > 0 && (
                        <div className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">
                          TG: {tas.map((t) => t.staffName).join(", ")}
                        </div>
                      )}
                    </TD>
                    <TD>
                      <div className="tabular-nums text-[var(--ink-primary)]">{schedule || "—"}</div>
                      {roomNames.length > 0 && (
                        <div className="mt-0.5 text-[12.5px] text-[var(--ink-muted)]">{roomNames.join(", ")}</div>
                      )}
                    </TD>
                    <TD align="right">
                      <span className="font-medium tabular-nums text-[var(--ink-primary)]">{c.studentCount}</span>
                    </TD>
                    <TD>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-[var(--ink-secondary)]">
                        <StatusDot tone={isOpen ? "warning" : "neutral"} />
                        {c.type}
                      </span>
                    </TD>
                    <TD align="right" className="whitespace-nowrap">
                      <span
                        className="inline-flex opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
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
                    </TD>
                  </TR>
                );
              })}
            </tbody>
          </DataTable>
          <div className="flex items-center justify-between gap-3 pt-3 text-[12.5px] text-[var(--ink-muted)]">
            <p className="tabular-nums">
              Hiển thị {start}–{end} trong tổng số {sorted.length} lớp
            </p>
            <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
          </div>
        </>
      )}

      <SlideOverDrawer
        open={drawerClass !== null}
        onClose={() => setDrawerClass(null)}
        title={drawerClass?.name ?? ""}
        footer={
          drawerClass ? (
            <div className="flex items-center gap-2">
              <Link
                href={`/attendance?classId=${drawerClass.id}&date=${todayStr()}`}
                className="btn-ghost"
              >
                Điểm danh
              </Link>
              <Link href={`/classes/${drawerClass.id}`} className="btn-primary ml-auto">
                Xem chi tiết
              </Link>
            </div>
          ) : undefined
        }
      >
        {drawerClass && (
          <div className="space-y-5 text-[13.5px] leading-[1.45]">
            <div>
              <p className="text-[var(--ink-secondary)]">
                {drawerClass.subject} · Khối {drawerClass.grade} · {drawerClass.type}
              </p>
              <p className="mt-1 tabular-nums text-[var(--ink-secondary)]">
                Học phí {fmt(drawerClass.defaultTuitionPerSession)}/buổi · Sĩ số {drawerClass.studentCount}
              </p>
            </div>
            <div>
              <p className="label">Lịch học &amp; phòng</p>
              {(drawerClass.slots || []).length > 0 ? (
                <ul className="space-y-1">
                  {(drawerClass.slots || []).map((s, i) => (
                    <li key={i} className="flex justify-between gap-3 tabular-nums">
                      <span>
                        {WD[s.weekday]}, {s.startTime}–{s.endTime}
                      </span>
                      <span className="text-[var(--ink-muted)]">{s.roomName || "—"}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[var(--ink-muted)]">Chưa có buổi học.</p>
              )}
            </div>
            <div>
              <p className="label">Giảng dạy</p>
              <ul className="space-y-1">
                {(drawerClass.teachers || []).map((t, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span>{t.staffName || "—"}</span>
                    <span className="text-[var(--ink-muted)]">
                      {t.role} · {fmt(t.salaryPerSession)}/buổi
                    </span>
                  </li>
                ))}
              </ul>
              {(drawerClass.teachers || []).length === 0 && (
                <p className="text-[var(--ink-muted)]">Chưa phân công.</p>
              )}
            </div>
            <div>
              <p className="label">Học sinh ({drawerStudents.length})</p>
              {drawerLoading ? (
                <TableSkeleton columns={[{ width: "w-2/3" }, { width: "w-1/4" }]} rows={5} />
              ) : drawerStudents.length === 0 ? (
                <p className="text-[var(--ink-muted)]">Chưa có học sinh.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {drawerPreview.map((s) => (
                    <li key={s.enrollmentId} className="flex items-center justify-between gap-3 py-2">
                      <Link
                        href={`/students/${s.studentId}`}
                        className="font-medium text-[var(--ink-primary)] hover:underline"
                      >
                        {s.name}
                      </Link>
                      <span className="text-[12.5px] text-[var(--ink-muted)]">
                        {s.code} · {s.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {drawerStudents.length > drawerPreview.length && (
                <p className="mt-2 text-[12.5px] text-[var(--ink-muted)]">
                  và {drawerStudents.length - drawerPreview.length} học sinh khác — xem đầy đủ tại trang chi tiết.
                </p>
              )}
            </div>
            {drawerDetail && (
              <p className="tabular-nums text-[12.5px] text-[var(--ink-muted)]">
                Tháng {curMonth()}: đã diễn ra {drawerDetail.sessionsHeld} buổi · đã hủy {drawerDetail.sessionsCancelled} buổi.
              </p>
            )}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
