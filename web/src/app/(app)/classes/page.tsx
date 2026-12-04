"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState, Menu, Pagination, Select, apiFetch, toast } from "@/components/ui";
import {
  DataTable,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
} from "@/components/primitives";
import { TopBarActions } from "@/components/TopBarActions";
import GlassSegmentedControl from "@/components/ui/GlassSegmentedControl";
import GlassSearchBubble from "@/components/ui/GlassSearchBubble";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import GlassSlideOverDrawer from "@/components/ui/GlassSlideOverDrawer";
import StatusBubble from "@/components/ui/StatusBubble";
import { formatVND } from "@/components/ui/format";

export const dynamic = "force-dynamic";

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const PAGE_SIZE = 8;

function curMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

type SortKey = "name" | "studentCount";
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
  const queryClient = useQueryClient();

  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => apiFetch<Klass[]>("/api/classes"),
    placeholderData: keepPreviousData,
  });
  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<Room[]>("/api/rooms").catch(() => [] as Room[]),
    placeholderData: keepPreviousData,
  });
  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<Staff[]>("/api/staff").catch(() => [] as Staff[]),
    placeholderData: keepPreviousData,
  });
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch<Record<string, string>>("/api/settings").catch(() => ({} as Record<string, string>)),
    placeholderData: keepPreviousData,
  });

  const classes = classesQuery.data ?? [];
  const rooms = roomsQuery.data ?? [];
  const staff = staffQuery.data ?? [];
  const loading = classesQuery.isPending;
  const err = classesQuery.isError
    ? (classesQuery.error instanceof Error ? classesQuery.error.message : "Không tải được danh sách lớp")
    : "";

  const [defaultTuition, setDefaultTuition] = useState(300000);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState<number | "">("");
  const [sort, setSort] = useState<SortState>(null);
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [drawerClass, setDrawerClass] = useState<Klass | null>(null);
  const [focusIdx, setFocusIdx] = useState<number | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState("");
  const [subject, setSubject] = useState("Toán");
  const [grade, setGrade] = useState(9);
  const [type, setType] = useState<"Tự mở" | "Liên kết">("Liên kết");
  const [tuition, setTuition] = useState(300000);
  const [slots, setSlots] = useState<Slot[]>([{ weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }]);
  const [teachers, setTeachers] = useState<Teacher[]>([{ staffId: 0, role: "GV chính", salaryPerSession: 2000000 }]);

  /* Học phí mặc định từ Cài đặt (giữ 300.000đ nếu Cài đặt không đọc được). */
  useEffect(() => {
    const v = Number(settingsQuery.data?.defaultTuition);
    if (Number.isFinite(v) && v > 0) {
      setDefaultTuition(v);
      if (!showForm) setTuition(v);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  const drawerDetailQuery = useQuery({
    queryKey: ["class-detail", drawerClass?.id ?? null, curMonth()],
    queryFn: () => apiFetch<ClassDetailMini>(`/api/classes/${drawerClass!.id}?month=${curMonth()}`),
    enabled: drawerClass !== null,
    placeholderData: keepPreviousData,
  });
  const drawerDetail = drawerDetailQuery.data ?? null;
  const drawerLoading = drawerDetailQuery.isPending;

  /* Về trang 1 mỗi khi bộ lọc đổi; reset vị trí bàn phím khi danh sách đổi. */
  useEffect(() => { setPage(1); }, [q, typeFilter, subjectFilter, gradeFilter]);
  useEffect(() => { setFocusIdx(null); }, [q, typeFilter, subjectFilter, gradeFilter, sort, page]);

  /* "/" focus ô tìm kiếm; ↑/↓ di chuyển giữa các dòng, Enter mở drawer. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchWrapRef.current?.querySelector("input")?.focus();
        return;
      }
      if (typing || drawerClass || showForm) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
      // Chỉ bắt phím khi focus đang ở thân trang hoặc trong bảng.
      const inTable = !!t && !!tableWrapRef.current?.contains(t);
      if (t !== document.body && !inTable) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIdx((i) => Math.min(pageItems.length - 1, (i ?? -1) + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIdx((i) => Math.max(0, (i ?? 1) - 1));
      } else if (e.key === "Enter" && focusIdx !== null && pageItems[focusIdx]) {
        openDrawer(pageItems[focusIdx]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerClass, showForm, focusIdx, q, typeFilter, subjectFilter, gradeFilter, sort, page]);

  function openDrawer(c: Klass) {
    setDrawerClass(c);
  }

  const createMutation = useMutation({
    mutationFn: (body: {
      name: string; subject: string; grade: number; type: "Tự mở" | "Liên kết";
      defaultTuitionPerSession: number; slots: Slot[]; teachers: Teacher[];
    }) => apiFetch("/api/classes", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      setShowForm(false);
      setName("");
      setSlots([{ weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }]);
      setTeachers([{ staffId: 0, role: "GV chính", salaryPerSession: 2000000 }]);
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không tạo được lớp"),
  });

  /* Xóa lớp dùng đúng endpoint DELETE /api/classes/[id] đã có sẵn
     (máy chủ chặn khi lớp còn học sinh ghi danh). */
  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/classes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast("Đã xóa lớp");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Không xóa được lớp", "error"),
  });

  function deleteClass(c: Klass) {
    if (!confirm(`Xóa lớp ${c.name}?`)) return;
    deleteMutation.mutate(c.id);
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
        formatVND(c.defaultTuitionPerSession),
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
    setFormErr("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function createClass(e: React.FormEvent) {
    e.preventDefault();
    setFormErr("");
    if (!name.trim()) { setFormErr("Nhập tên lớp."); return; }
    const validSlots = slots.filter((s) => s.roomId > 0);
    if (validSlots.length === 0) { setFormErr("Chọn phòng cho ít nhất một buổi học."); return; }
    const validTeachers = teachers.filter((t) => t.staffId > 0);
    if (validTeachers.length === 0) { setFormErr("Chọn ít nhất một giáo viên."); return; }
    createMutation.mutate({
      name: name.trim(), subject, grade: Number(grade), type,
      defaultTuitionPerSession: Number(tuition),
      slots: validSlots.map(({ weekday, startTime, endTime, roomId }) => ({ weekday, startTime, endTime, roomId })),
      teachers: validTeachers,
    });
  }

  const drawerStudents = drawerDetail?.students ?? [];
  const drawerPreview = drawerStudents.slice(0, 8);
  const saving = createMutation.isPending;

  return (
    <div className="space-y-4">
      <TopBarActions>
        <button type="button" onClick={exportCSV} disabled={loading || sorted.length === 0} className="btn-ghost">
          Xuất Excel
        </button>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="btn-primary">
          {showForm ? "Đóng form" : "+ Tạo lớp mới"}
        </button>
      </TopBarActions>

      {/* ---------- Create form ---------- */}
      {showForm && (
        <form
          onSubmit={createClass}
          className="soft-panel space-y-4 rounded-[22px] p-5"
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
              <p className="mt-1 text-xs text-[var(--ink-muted)]">Mặc định từ Cài đặt: {formatVND(defaultTuition)}</p>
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
                    ...rooms.map((r) => ({ value: r.id, label: `${r.name} (${formatVND(r.defaultPrice)})` })),
                  ]}
                  onChange={(v) => setSlots(slots.map((x, j) => j === i ? { ...x, roomId: Number(v) } : x))}
                  ariaLabel="Chọn phòng"
                  className="w-44"
                />
                {slots.length > 1 && (
                  <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setSlots([...slots, { weekday: 1, startTime: "17:30", endTime: "20:00", roomId: 0 }])}>+ Thêm buổi</button>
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
                  <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setTeachers(teachers.filter((_, j) => j !== i))}>Xóa</button>
                )}
              </div>
            ))}
            <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setTeachers([...teachers, { staffId: 0, role: "Trợ giảng", salaryPerSession: 375000 }])}>+ Thêm người</button>
          </div>

          {formErr && <p className="text-sm text-[var(--danger)]">{formErr}</p>}
          <button className="btn-primary" disabled={saving}>{saving ? "Đang lưu…" : "Tạo lớp"}</button>
        </form>
      )}

      {/* ---------- Toolbar ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <GlassSegmentedControl
          items={[
            { id: "", label: "Tất cả", count: countAll },
            { id: "Tự mở", label: "Tự mở", count: countTuMo },
            { id: "Liên kết", label: "Liên kết", count: countLienKet },
          ]}
          value={typeFilter}
          onChange={(id) => setTypeFilter(id)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div ref={searchWrapRef}>
            <GlassSearchBubble
              value={q}
              onChange={setQ}
              placeholder="Tìm tên lớp, môn, giáo viên..."
            />
          </div>
          <GlassFilterPill
            label="Môn học"
            value={subjectFilter === "" ? null : subjectFilter}
            options={subjects.map((s) => ({ value: s, label: s }))}
            onChange={(v) => setSubjectFilter(v ?? "")}
          />
          <GlassFilterPill
            label="Khối"
            value={gradeFilter === "" ? null : String(gradeFilter)}
            options={grades.map((g) => ({ value: String(g), label: `Khối ${g}` }))}
            onChange={(v) => setGradeFilter(v === null ? "" : Number(v))}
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
      </div>

      {err && classes.length === 0 && !loading ? (
        <EmptyState
          title={err}
          action={
            <button type="button" onClick={() => classesQuery.refetch()} className="btn-primary">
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
          <div ref={tableWrapRef} tabIndex={0} aria-label="Danh sách lớp học" className="soft-panel overflow-hidden rounded-[22px] outline-none">
          <DataTable>
            <colgroup>
              <col style={{ width: "26%" }} />
              <col style={{ width: "23%" }} />
              <col style={{ width: "23%" }} />
              <col style={{ width: "11%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "4%" }} />
            </colgroup>
            <THead>
              <TR>
                <TH>
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
                  >
                    Lớp học
                    <SortChevron active={sort?.key === "name"} dir={sort?.key === "name" ? sort.dir : 1} />
                  </button>
                </TH>
                <TH>Giảng dạy</TH>
                <TH>Lịch &amp; phòng</TH>
                <TH align="right" sortable sorted={sort?.key === "studentCount" ? (sort.dir === 1 ? "asc" : "desc") : undefined} onSort={() => toggleSort("studentCount")}>
                  Sĩ số
                </TH>
                <TH>Loại hình</TH>
                <TH align="right">{""}</TH>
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
                  <TR
                    key={c.id}
                    onClick={() => { setFocusIdx(rowIdx); openDrawer(c); }}
                    className={rowIdx === focusIdx ? "bg-[var(--surface-hover)]" : ""}
                  >
                    <TD>
                      <div className="text-[15px] font-semibold text-[var(--ink-primary)]">{c.name}</div>
                      <div className="mt-0.5 text-[13px] text-[var(--ink-muted)]">
                        {c.subject} · Khối {c.grade}
                      </div>
                    </TD>
                    <TD>
                      <div className="text-[15px] text-[var(--ink-primary)]">
                        {gvs.length > 0
                          ? gvs.map((t) => `${t.staffName || ""}${t.role === "GV phụ" ? " (phụ)" : ""}`).join(", ")
                          : "—"}
                      </div>
                      {tas.length > 0 && (
                        <div className="mt-0.5 text-[13px] text-[var(--ink-muted)]">
                          TG: {tas.map((t) => t.staffName).join(", ")}
                        </div>
                      )}
                    </TD>
                    <TD>
                      <div className="tnum text-[14.5px] text-[var(--ink-primary)]">{schedule || "—"}</div>
                      {roomNames.length > 0 && (
                        <div className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{roomNames.join(", ")}</div>
                      )}
                    </TD>
                    <TD align="right" className="pr-10">
                      <span className="tnum text-[15px] font-semibold text-[var(--ink-primary)]">{c.studentCount}</span>
                    </TD>
                    <TD>
                      <StatusBubble tone={isOpen ? "amber" : "slate"}>{c.type}</StatusBubble>
                    </TD>
                    <TD align="right" className="whitespace-nowrap">
                      <span
                        className="inline-flex opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Menu
                          ariaLabel={`Thao tác với lớp ${c.name}`}
                          dropUp={rowIdx >= pageItems.length - 2}
                          buttonClassName="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors duration-150 ease-out hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
                          items={[
                            { label: "Điểm danh", onClick: () => router.push(`/attendance?classId=${c.id}&date=${todayStr()}`) },
                            { label: "Chỉnh sửa", onClick: () => router.push(`/classes/${c.id}`) },
                            { label: "Nhân bản", onClick: () => cloneClass(c) },
                            { label: "Xóa lớp", danger: true, onClick: () => deleteClass(c) },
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
          </div>
          <div className="flex items-center justify-between gap-3 pt-3 text-[12.5px] text-[var(--ink-muted)]">
            <p className="tnum">
              Hiển thị {start}–{end} trong tổng số {sorted.length} lớp
            </p>
            <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
          </div>
        </>
      )}

      <GlassSlideOverDrawer
        open={drawerClass !== null}
        onClose={() => setDrawerClass(null)}
        title={drawerClass?.name ?? ""}
      >
        {drawerClass && (
          <div className="space-y-5 text-[13.5px] leading-[1.45]">
            <div>
              <p className="text-[var(--ink-secondary)]">
                {drawerClass.subject} · Khối {drawerClass.grade} · {drawerClass.type}
              </p>
              <p className="mt-1 tnum text-[var(--ink-secondary)]">
                Học phí {formatVND(drawerClass.defaultTuitionPerSession)}/buổi · Sĩ số {drawerClass.studentCount}
              </p>
            </div>
            <div>
              <p className="label">Lịch học &amp; phòng</p>
              {(drawerClass.slots || []).length > 0 ? (
                <ul className="space-y-1">
                  {(drawerClass.slots || []).map((s, i) => (
                    <li key={i} className="flex justify-between gap-3 tnum">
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
              {(drawerClass.teachers || []).length > 0 ? (
                <ul className="space-y-1">
                  {(drawerClass.teachers || []).map((t, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{t.staffName || "—"}</span>
                      <span className="text-[var(--ink-muted)]">
                        {t.role} · {formatVND(t.salaryPerSession)}/buổi
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[var(--ink-muted)]">—</p>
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
              <p className="tnum text-[12.5px] text-[var(--ink-muted)]">
                Tháng {curMonth()}: đã diễn ra {drawerDetail.sessionsHeld} buổi · đã hủy {drawerDetail.sessionsCancelled} buổi.
              </p>
            )}
            <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Link
                href={`/attendance?classId=${drawerClass.id}&date=${todayStr()}`}
                className="btn-primary"
              >
                Mở điểm danh
              </Link>
              <Link href={`/classes/${drawerClass.id}`} className="btn-ghost ml-auto">
                Xem chi tiết
              </Link>
            </div>
          </div>
        )}
      </GlassSlideOverDrawer>
    </div>
  );
}
