"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/components/ui";
import { Select } from "@/components/ui";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

export type ClassListItem = {
  id: number;
  name: string;
  subject: string;
  grade: number | string;
  type: string;
  startDate: string | null;
  endDate: string | null;
  note: string;
  defaultTuitionPerSession: number;
  studentCount: number;
  slots: {
    id: number;
    weekday: number;
    startTime: string;
    endTime: string;
    teacherId: number | null;
    roomId: number | null;
    roomName?: string;
    roomPrice: number;
  }[];
  teachers: { staffId: number; staffName?: string; role: string; salaryPerSession: number }[];
};
type StaffItem = { id: number; name: string; role: string };
type RoomItem = { id: number; name: string; defaultPrice: number };

const WD_FULL = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

type SlotDraft = {
  id: number | null;
  weekday: number;
  startTime: string;
  endTime: string;
  teacherId: number | null;
  roomId: number | null;
  roomPrice: number;
};

async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...opts });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.error || `Lỗi ${res.status}`);
  return j.data as T;
}

/* Form Thiết lập lớp của hệ gốc (ClassForm): tên, loại hình, môn, khối,
   ngày bắt đầu/kết thúc, học phí mặc định, ghi chú; giáo viên + trợ giảng
   riêng; mỗi buổi gồm thứ, giờ, giáo viên buổi, phòng, giá phòng. */
export default function ClassForm({
  initial,
  staffList,
  rooms,
  onClose,
}: {
  initial: ClassListItem | null;
  staffList: StaffItem[];
  rooms: RoomItem[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(initial?.name ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [grade, setGrade] = useState(initial?.grade ? String(initial.grade) : "");
  const [type, setType] = useState(initial?.type === "Tự mở" ? "tu_mo" : "lien_ket");
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  const [tuition, setTuition] = useState(initial?.defaultTuitionPerSession ?? 0);
  const [tuitionTouched, setTuitionTouched] = useState(false);
  const [note, setNote] = useState(initial?.note ?? "");
  const [teachers, setTeachers] = useState<{ staffId: number; role: string; salaryPerSession: number }[]>(
    (initial?.teachers ?? [])
      .filter((t) => t.role !== "Trợ giảng")
      .map((t) => ({ staffId: t.staffId, role: t.role === "GV phụ" ? "GV phụ" : "GV chính", salaryPerSession: t.salaryPerSession })),
  );
  const [tas, setTas] = useState<{ staffId: number; salaryPerSession: number }[]>(
    (initial?.teachers ?? [])
      .filter((t) => t.role === "Trợ giảng")
      .map((t) => ({ staffId: t.staffId, salaryPerSession: t.salaryPerSession })),
  );
  const [slots, setSlots] = useState<SlotDraft[]>(() => {
    const fromInitial = (initial?.slots ?? []).map((s) => ({
      id: s.id,
      weekday: s.weekday,
      startTime: s.startTime,
      endTime: s.endTime,
      teacherId: s.teacherId ?? null,
      roomId: s.roomId ?? null,
      roomPrice: s.roomPrice ?? 0,
    }));
    return fromInitial.length > 0
      ? fromInitial
      : [{ id: null, weekday: 1, startTime: "17:30", endTime: "20:00", teacherId: null, roomId: null, roomPrice: 0 }];
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Lớp MỚI: học phí ban đầu lấy từ "Học phí mặc định" trong Cài đặt.
  useEffect(() => {
    if (initial != null || tuitionTouched) return;
    apiFetch<Record<string, string>>("/api/settings")
      .then((s) => {
        const v = Number(s.defaultTuition);
        if (Number.isFinite(v) && v > 0) setTuition(v);
      })
      .catch(() => {});
  }, [initial, tuitionTouched]);

  async function save() {
    setError("");
    if (!name.trim()) { setError("Nhập tên lớp."); return; }
    if (!(tuition > 0)) { setError("Học phí phải lớn hơn 0."); return; }
    if (slots.length === 0) { setError("Thêm ít nhất một buổi học trong tuần."); return; }
    if (slots.some((s) => !s.roomId)) { setError("Chọn phòng cho mọi buổi học."); return; }
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        subject,
        grade: Number(grade) || 0,
        type: type === "tu_mo" ? "Tự mở" : "Liên kết",
        startDate: startDate || null,
        endDate: endDate || null,
        defaultTuitionPerSession: tuition,
        note,
        teachers: [
          ...teachers.map((t) => ({ staffId: t.staffId, role: t.role, salaryPerSession: t.salaryPerSession })),
          ...tas.map((t) => ({ staffId: t.staffId, role: "Trợ giảng", salaryPerSession: t.salaryPerSession })),
        ].filter((t) => t.staffId > 0),
        slots: slots.map((s) => ({
          id: s.id ?? undefined,
          weekday: s.weekday,
          startTime: s.startTime,
          endTime: s.endTime,
          teacherId: s.teacherId,
          roomId: s.roomId,
          roomPrice: s.roomPrice,
        })),
      };
      if (initial) {
        await api(`/api/classes/${initial.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } else {
        await api("/api/classes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["classes"] });
      await queryClient.invalidateQueries({ queryKey: ["class-detail"] });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được lớp");
    } finally {
      setSaving(false);
    }
  }

  const staffOptions = (value: number | null, onPick: (id: number) => void, label: string) => (
    <Select
      value={value ?? 0}
      options={[
        { value: 0, label: "— Chọn —" },
        ...staffList.map((s) => ({ value: s.id, label: s.name })),
      ]}
      onChange={(v) => onPick(Number(v) || 0)}
      ariaLabel={label}
    />
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div
        className="soft-panel my-8 w-full max-w-3xl rounded-[22px] p-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={initial ? `Thiết lập lớp — ${initial.name}` : "Thêm lớp mới"}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-[var(--ink-primary)]">
            {initial ? `Thiết lập lớp — ${initial.name}` : "Thêm lớp mới"}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost px-3" aria-label="Đóng">
            ×
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Tên lớp *</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Tên lớp" />
          </div>
          <div>
            <label className="label">Loại hình</label>
            <Select
              value={type}
              options={[
                { value: "lien_ket", label: "Liên kết" },
                { value: "tu_mo", label: "Tự mở" },
              ]}
              onChange={(v) => setType(String(v))}
              ariaLabel="Loại hình"
            />
          </div>
          <div>
            <label className="label">Môn</label>
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Môn" />
          </div>
          <div>
            <label className="label">Khối</label>
            <input className="input" type="number" min={6} max={12} value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="Khối" />
          </div>
          <div>
            <label className="label">Ngày bắt đầu</label>
            <VietnameseDatePicker value={startDate} onChange={setStartDate} ariaLabel="Ngày bắt đầu" className="w-full" />
          </div>
          <div>
            <label className="label">Ngày kết thúc</label>
            <VietnameseDatePicker value={endDate} onChange={setEndDate} ariaLabel="Ngày kết thúc" className="w-full" />
          </div>
          <div>
            <label className="label">Học phí mặc định/buổi (đ) — áp dụng cho mọi tháng chưa đặt giá riêng</label>
            <input
              className="input"
              type="number"
              value={tuition || ""}
              onChange={(e) => {
                setTuition(Number(e.target.value));
                setTuitionTouched(true);
              }}
              aria-label="Học phí mặc định mỗi buổi"
            />
            {initial != null && (
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Đổi giá này chỉ áp dụng từ tháng hiện tại trở đi; hệ thống tự giữ giá cũ cho các tháng đã qua.
              </p>
            )}
            {tuition <= 0 && <p className="mt-1 text-xs text-[var(--danger)]">Học phí phải lớn hơn 0.</p>}
          </div>
          <div>
            <label className="label">Ghi chú</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú lớp" />
          </div>
        </div>

        <h4 className="mb-2 mt-5 text-sm font-semibold text-[var(--ink-primary)]">Giáo viên</h4>
        {teachers.map((t, i) => (
          <div key={i} className="mb-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              {staffOptions(t.staffId, (id) => setTeachers(teachers.map((x, j) => (j === i ? { ...x, staffId: id } : x))), `Giáo viên ${i + 1}`)}
            </div>
            <div>
              <label className="label">Vai trò</label>
              <Select
                value={t.role}
                options={[
                  { value: "GV chính", label: "GV chính" },
                  { value: "GV phụ", label: "GV phụ" },
                ]}
                onChange={(v) => setTeachers(teachers.map((x, j) => (j === i ? { ...x, role: String(v) } : x)))}
                ariaLabel={`Vai trò của giáo viên ${i + 1}`}
                className="w-32"
              />
            </div>
            <div>
              <label className="label">Lương/buổi (đ)</label>
              <input
                className="input w-36"
                type="number"
                value={t.salaryPerSession}
                onChange={(e) => setTeachers(teachers.map((x, j) => (j === i ? { ...x, salaryPerSession: Number(e.target.value) } : x)))}
                aria-label={`Lương buổi của giáo viên ${i + 1}`}
              />
            </div>
            <button type="button" aria-label={`Xóa giáo viên ${i + 1}`} className="px-2 text-[var(--danger)]" onClick={() => setTeachers(teachers.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn-ghost px-3 text-sm"
          onClick={() =>
            setTeachers([
              ...teachers,
              { staffId: staffList[0]?.id ?? 0, role: teachers.some((t) => t.role === "GV chính") ? "GV phụ" : "GV chính", salaryPerSession: 0 },
            ])
          }
        >
          + Thêm giáo viên
        </button>

        <h4 className="mb-2 mt-5 text-sm font-semibold text-[var(--ink-primary)]">Trợ giảng</h4>
        {tas.map((t, i) => (
          <div key={i} className="mb-2 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              {staffOptions(t.staffId, (id) => setTas(tas.map((x, j) => (j === i ? { ...x, staffId: id } : x))), `Trợ giảng ${i + 1}`)}
            </div>
            <div>
              <label className="label">Lương/buổi (đ)</label>
              <input
                className="input w-36"
                type="number"
                value={t.salaryPerSession}
                onChange={(e) => setTas(tas.map((x, j) => (j === i ? { ...x, salaryPerSession: Number(e.target.value) } : x)))}
                aria-label={`Lương buổi của trợ giảng ${i + 1}`}
              />
            </div>
            <button type="button" aria-label={`Xóa trợ giảng ${i + 1}`} className="px-2 text-[var(--danger)]" onClick={() => setTas(tas.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
        <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setTas([...tas, { staffId: staffList[0]?.id ?? 0, salaryPerSession: 375000 }])}>
          + Thêm trợ giảng
        </button>

        <h4 className="mb-1 mt-5 text-sm font-semibold text-[var(--ink-primary)]">Lịch học cố định trong tuần</h4>
        <p className="mb-2 text-xs text-[var(--ink-muted)]">
          Mỗi buổi gồm thứ, giờ, giáo viên phụ trách buổi đó, phòng và đơn giá phòng của buổi đó. Hệ thống tự sinh lưới
          nghiệm thu phòng theo tháng từ lịch này.
        </p>
        {slots.map((s, i) => (
          <div key={s.id ?? `new-${i}`} className="mb-2 grid grid-cols-2 gap-2 rounded-[16px] border border-[var(--border-subtle)] p-3 sm:grid-cols-6">
            <div>
              <label className="label">Thứ</label>
              <Select
                value={s.weekday}
                options={[1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: d, label: WD_FULL[d % 7] }))}
                onChange={(v) => setSlots(slots.map((x, j) => (j === i ? { ...x, weekday: Number(v) } : x)))}
                ariaLabel={`Thứ của buổi ${i + 1}`}
              />
            </div>
            <div>
              <label className="label">Giờ bắt đầu</label>
              <input className="input" value={s.startTime} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, startTime: e.target.value } : x)))} aria-label={`Giờ bắt đầu buổi ${i + 1}`} />
            </div>
            <div>
              <label className="label">Giờ kết thúc</label>
              <input className="input" value={s.endTime} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, endTime: e.target.value } : x)))} aria-label={`Giờ kết thúc buổi ${i + 1}`} />
            </div>
            <div>
              <label className="label">Giáo viên buổi</label>
              {staffOptions(s.teacherId, (id) => setSlots(slots.map((x, j) => (j === i ? { ...x, teacherId: id || null } : x))), `Giáo viên của buổi ${i + 1}`)}
            </div>
            <div>
              <label className="label">Phòng</label>
              <Select
                value={s.roomId ?? 0}
                options={[
                  { value: 0, label: "— Chọn phòng —" },
                  ...rooms.map((r) => ({ value: r.id, label: r.name })),
                ]}
                onChange={(v) => {
                  const roomId = Number(v) || null;
                  const room = rooms.find((r) => r.id === roomId);
                  setSlots(slots.map((x, j) => (j === i ? { ...x, roomId, roomPrice: room ? room.defaultPrice : x.roomPrice } : x)));
                }}
                ariaLabel={`Phòng của buổi ${i + 1}`}
              />
            </div>
            <div className="flex items-end gap-1">
              <div className="flex-1">
                <label className="label">Giá phòng/buổi (đ)</label>
                <input className="input" type="number" value={s.roomPrice} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, roomPrice: Number(e.target.value) } : x)))} aria-label={`Giá phòng của buổi ${i + 1}`} />
              </div>
              <button type="button" aria-label={`Xóa buổi ${i + 1}`} className="px-2 pb-2 text-[var(--danger)]" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          className="btn-ghost px-3 text-sm"
          onClick={() =>
            setSlots([...slots, { id: null, weekday: 1, startTime: "17:30", endTime: "20:00", teacherId: teachers[0]?.staffId ?? null, roomId: null, roomPrice: 0 }])
          }
        >
          + Thêm buổi trong tuần
        </button>

        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Hủy
          </button>
          <button type="button" className="btn-primary" disabled={!name.trim() || tuition <= 0 || saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu thiết lập lớp"}
          </button>
        </div>
      </div>
    </div>
  );
}
