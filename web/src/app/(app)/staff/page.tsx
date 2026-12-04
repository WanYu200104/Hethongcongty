"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { apiFetch, ConfirmDialog, EmptyState, Modal, toast } from "@/components/ui";
import { TopBarActions } from "@/components/TopBarActions";
import GlassSearchBubble from "@/components/ui/GlassSearchBubble";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import GlassSlideOverDrawer from "@/components/ui/GlassSlideOverDrawer";
import StatusBubble, { type StatusTone } from "@/components/ui/StatusBubble";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import { formatVND } from "@/components/ui/format";

export const dynamic = "force-dynamic";

type Staff = {
  id: number;
  name: string;
  role: string;
  subjects: string[];
  cccd?: string | null;
  email?: string | null;
  phone?: string | null;
  bankAccount?: string | null;
  bankName?: string | null;
  bankHolder?: string | null;
  startDate?: string | null;
  status?: string | null;
  salaryPerSession?: number | null;
  mgmtFeePercent?: number | null;
  note?: string | null;
};

const EMPTY_FORM: Staff = {
  id: 0,
  name: "",
  role: "Giáo viên",
  subjects: [],
  cccd: "",
  email: "",
  phone: "",
  bankAccount: "",
  bankName: "",
  bankHolder: "",
  startDate: "",
  status: "Đang làm việc",
  salaryPerSession: null,
  mgmtFeePercent: null,
  note: "",
};

const STATUS_OPTIONS = [
  { value: "Đang làm việc", label: "Đang làm việc" },
  { value: "Tạm nghỉ", label: "Tạm nghỉ" },
  { value: "Đã nghỉ", label: "Đã nghỉ" },
];

function statusTone(status?: string | null): StatusTone {
  if (status === "Đang làm việc") return "green";
  if (status === "Đã nghỉ") return "red";
  if (status === "Tạm nghỉ") return "amber";
  return "slate";
}

function DrawerRow({ label, value, tabular }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div className="grid grid-cols-[128px_1fr] gap-2 border-b border-[var(--hairline)] py-2.5 text-[14px] leading-[1.45] last:border-0">
      <span className="text-[var(--ink-muted)]">{label}</span>
      <span className={`font-medium text-[var(--ink-primary)] ${tabular ? "tnum" : ""}`}>{value}</span>
    </div>
  );
}

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="mb-2 text-[15px] font-semibold text-[var(--ink-primary)]">{title}</h3>
      {children}
    </section>
  );
}

function StaffSkeleton() {
  return (
    <div className="soft-panel divide-y divide-[var(--hairline)] rounded-[22px]" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton h-[16px] w-2/5" />
            <div className="skeleton h-[13px] w-3/5" />
          </div>
          <div className="skeleton h-[16px] w-24" />
          <div className="skeleton h-[24px] w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function StaffListPage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<Staff>(EMPTY_FORM);
  const [subjectsText, setSubjectsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<Staff | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<Staff | null>(null);
  const [editSubjectsText, setEditSubjectsText] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const { data: staff = [], isPending, isError, refetch } = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<Staff[]>("/api/staff"),
    placeholderData: keepPreviousData,
  });

  // "/" focuses the search bubble (same shortcut as before the refactor).
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        toolbarRef.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (isError) toast("Không tải được danh sách nhân sự", "error");
  }, [isError]);

  const roles = useMemo(
    () => Array.from(new Set(staff.map((s) => s.role).filter(Boolean))),
    [staff],
  );

  const filtered = staff.filter((s) => {
    const hay = `${s.name} ${s.role} ${(s.subjects || []).join(" ")} ${s.phone || ""}`.toLowerCase();
    return (
      (!q || hay.includes(q.toLowerCase())) &&
      (!roleFilter || s.role === roleFilter) &&
      (!statusFilter || s.status === statusFilter)
    );
  });

  const createMutation = useMutation({
    mutationFn: async (payload: Omit<Staff, "id">) =>
      apiFetch("/api/staff", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast("Đã thêm nhân sự");
      setShowCreate(false);
      setForm(EMPTY_FORM);
      setSubjectsText("");
      queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : "Không thêm được nhân sự", "error"),
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: Staff) =>
      apiFetch<Staff>(`/api/staff/${payload.id}`, { method: "PUT", body: JSON.stringify(payload) }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["staff"] });
      const previous = queryClient.getQueryData<Staff[]>(["staff"]);
      queryClient.setQueryData<Staff[]>(["staff"], (old) =>
        (old || []).map((s) => (s.id === payload.id ? payload : s)),
      );
      return { previous };
    },
    onError: (err, _payload, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["staff"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không lưu được hồ sơ", "error");
    },
    onSuccess: (updated) => {
      setSelected(updated);
      setEditForm(updated);
      setEditSubjectsText((updated.subjects || []).join(", "));
      setEditing(false);
      toast("Đã lưu hồ sơ nhân sự");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["staff"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiFetch(`/api/staff/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["staff"] });
      const previous = queryClient.getQueryData<Staff[]>(["staff"]);
      queryClient.setQueryData<Staff[]>(["staff"], (old) => (old || []).filter((s) => s.id !== id));
      return { previous };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["staff"], ctx.previous);
      toast(err instanceof Error ? err.message : "Không xóa được nhân sự", "error");
    },
    onSuccess: () => {
      toast("Đã xóa nhân sự");
      setShowDelete(false);
      setSelected(null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["staff"] }),
  });

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        subjects: subjectsText.split(",").map((x) => x.trim()).filter(Boolean),
        salaryPerSession: form.salaryPerSession ?? null,
        mgmtFeePercent: form.mgmtFeePercent ?? null,
      };
      delete (payload as Partial<Staff>).id;
      await createMutation.mutateAsync(payload);
    } finally {
      setSaving(false);
    }
  };

  const openDetail = (s: Staff) => {
    setSelected(s);
    setEditing(false);
    setEditForm(s);
    setEditSubjectsText((s.subjects || []).join(", "));
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm) return;
    setEditSaving(true);
    try {
      // PUT /api/staff/:id yêu cầu FULL record — thiếu field sẽ bị blank.
      const payload: Staff = {
        ...editForm,
        subjects: editSubjectsText.split(",").map((x) => x.trim()).filter(Boolean),
      };
      await updateMutation.mutateAsync(payload);
    } finally {
      setEditSaving(false);
    }
  };

  const removeSelected = async () => {
    if (!selected) return;
    setDeleting(true);
    try {
      await deleteMutation.mutateAsync(selected.id);
    } finally {
      setDeleting(false);
    }
  };

  const setEdit = <K extends keyof Staff>(key: K, value: Staff[K]) =>
    setEditForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  return (
    <div className="space-y-6">
      <TopBarActions>
        <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
          Thêm nhân sự
        </button>
      </TopBarActions>

      <div ref={toolbarRef} className="flex h-10 flex-wrap items-center gap-2">
        <GlassSearchBubble
          value={q}
          onChange={setQ}
          placeholder="Tìm theo tên, môn dạy, SĐT…"
        />
        <GlassFilterPill
          label="Vai trò"
          value={roleFilter}
          options={roles.map((r) => ({ value: r, label: r }))}
          onChange={setRoleFilter}
        />
        <GlassFilterPill
          label="Trạng thái"
          value={statusFilter}
          options={STATUS_OPTIONS}
          onChange={setStatusFilter}
        />
      </div>

      {isPending ? (
        <StaffSkeleton />
      ) : isError && staff.length === 0 ? (
        <EmptyState
          title="Không tải được danh sách nhân sự."
          action={
            <button type="button" className="btn-ghost" onClick={() => refetch()}>
              Thử lại
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Chưa có nhân sự nào"
          hint={q || roleFilter || statusFilter ? "Thử đổi từ khóa tìm kiếm." : "Bấm “Thêm nhân sự” để tạo hồ sơ đầu tiên."}
        />
      ) : (
        <div className="soft-panel divide-y divide-[var(--hairline)] overflow-hidden rounded-[22px]">
          {filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => openDetail(s)}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left transition-colors duration-150 ease-[var(--ease-snap)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-halo)] sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto_auto] sm:gap-4"
            >
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-[var(--ink-primary)]">
                  {s.name}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-[var(--ink-muted)]">
                  {[s.email, s.phone].filter(Boolean).join(" · ") || "—"}
                </span>
              </span>
              <span className="hidden min-w-0 sm:block">
                <span className="block truncate text-[14px] text-[var(--ink-primary)]">{s.role || "—"}</span>
                <span className="mt-0.5 block truncate text-[13px] text-[var(--ink-muted)]">
                  {(s.subjects || []).join(", ") || "—"}
                </span>
              </span>
              <span className="hidden text-right sm:block">
                <span className="tnum block text-[14px] text-[var(--ink-primary)]">
                  {s.salaryPerSession != null ? `${formatVND(s.salaryPerSession)}/buổi` : "—"}
                </span>
                <span className="tnum mt-0.5 block text-[13px] text-[var(--ink-muted)]">
                  {s.mgmtFeePercent != null ? `Phí quản lý ${s.mgmtFeePercent}%` : ""}
                </span>
              </span>
              <span className="justify-self-end">
                <StatusBubble tone={statusTone(s.status)}>{s.status || "—"}</StatusBubble>
              </span>
            </button>
          ))}
        </div>
      )}
      {!isPending && filtered.length > 0 && (
        <p className="tnum text-[13px] text-[var(--ink-muted)]">
          Tổng: {filtered.length} nhân sự
        </p>
      )}

      {/* ---- Slide-over: hồ sơ nhân sự (xem + sửa + xóa) ---- */}
      <GlassSlideOverDrawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name || "Hồ sơ nhân sự"}
      >
        {selected && !editing && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <StatusBubble tone={statusTone(selected.status)}>{selected.status || "—"}</StatusBubble>
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => setShowDelete(true)}>
                  Xóa nhân sự
                </button>
                <button type="button" className="btn-primary" onClick={() => setEditing(true)}>
                  Sửa hồ sơ
                </button>
              </div>
            </div>
            <div className="mt-4">
              <DrawerSection title="Thông tin cá nhân">
                <DrawerRow label="Vai trò" value={selected.role || "—"} />
                <DrawerRow label="Môn dạy" value={(selected.subjects || []).join(", ") || "—"} />
                <DrawerRow label="CCCD" value={selected.cccd || "—"} tabular />
                <DrawerRow label="Email" value={selected.email || "—"} />
                <DrawerRow label="SĐT" value={selected.phone || "—"} tabular />
                <DrawerRow label="Ngày bắt đầu" value={selected.startDate || "—"} tabular />
                <DrawerRow label="Trạng thái" value={selected.status || "—"} />
                {selected.note && <DrawerRow label="Ghi chú" value={selected.note} />}
              </DrawerSection>
              <DrawerSection title="Thông tin chuyển khoản">
                <DrawerRow label="Số tài khoản" value={selected.bankAccount || "—"} tabular />
                <DrawerRow label="Tên ngân hàng" value={selected.bankName || "—"} />
                <DrawerRow label="Tên chủ tài khoản" value={selected.bankHolder || "—"} />
              </DrawerSection>
              <DrawerSection title="Lương và phí quản lý">
                <DrawerRow
                  label="Lương / buổi"
                  value={selected.salaryPerSession != null ? formatVND(selected.salaryPerSession) : "—"}
                  tabular
                />
                <DrawerRow
                  label="Phí quản lý (lớp liên kết)"
                  value={selected.mgmtFeePercent != null ? `${selected.mgmtFeePercent}%` : "—"}
                  tabular
                />
              </DrawerSection>
            </div>
          </div>
        )}
        {selected && editing && editForm && (
          <form onSubmit={saveEdit} className="grid gap-4">
            <div>
              <label className="label" htmlFor="d-name">Họ tên *</label>
              <input id="d-name" className="input" required value={editForm.name} onChange={(e) => setEdit("name", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-role">Vai trò *</label>
              <input id="d-role" className="input" required list="role-list-drawer" value={editForm.role} onChange={(e) => setEdit("role", e.target.value)} />
              <datalist id="role-list-drawer">
                <option value="Giáo viên" />
                <option value="Trợ giảng" />
                <option value="Nhân sự bộ phận" />
                <option value="Quản lý" />
              </datalist>
            </div>
            <div>
              <label className="label" htmlFor="d-subjects">Môn dạy (phân tách bằng dấu phẩy)</label>
              <input id="d-subjects" className="input" value={editSubjectsText} onChange={(e) => setEditSubjectsText(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-cccd">CCCD</label>
              <input id="d-cccd" className="input" value={editForm.cccd || ""} onChange={(e) => setEdit("cccd", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-email">Email</label>
              <input id="d-email" type="email" className="input" value={editForm.email || ""} onChange={(e) => setEdit("email", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-phone">SĐT</label>
              <input id="d-phone" className="input" value={editForm.phone || ""} onChange={(e) => setEdit("phone", e.target.value)} />
            </div>
            <div>
              <label className="label">Ngày bắt đầu</label>
              <VietnameseDatePicker value={editForm.startDate || ""} onChange={(v) => setEdit("startDate", v)} ariaLabel="Ngày bắt đầu" className="w-full" />
            </div>
            <div>
              <label className="label" htmlFor="d-status">Trạng thái</label>
              <input id="d-status" className="input" value={editForm.status || ""} onChange={(e) => setEdit("status", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-salary">Lương / buổi (đ)</label>
              <input id="d-salary" type="number" min={0} className="input" value={editForm.salaryPerSession ?? ""} onChange={(e) => setEdit("salaryPerSession", e.target.value ? Number(e.target.value) : null)} />
            </div>
            <div>
              <label className="label" htmlFor="d-fee">Phí quản lý (%) — lớp liên kết</label>
              <input id="d-fee" type="number" min={0} max={100} step="0.5" className="input" value={editForm.mgmtFeePercent ?? ""} onChange={(e) => setEdit("mgmtFeePercent", e.target.value ? Number(e.target.value) : null)} />
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">Thông tin chuyển khoản</h3>
            <div>
              <label className="label" htmlFor="d-bank-acc">Số tài khoản</label>
              <input id="d-bank-acc" className="input" value={editForm.bankAccount || ""} onChange={(e) => setEdit("bankAccount", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-bank-name">Tên ngân hàng</label>
              <input id="d-bank-name" className="input" value={editForm.bankName || ""} onChange={(e) => setEdit("bankName", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-bank-holder">Tên chủ tài khoản</label>
              <input id="d-bank-holder" className="input" value={editForm.bankHolder || ""} onChange={(e) => setEdit("bankHolder", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="d-note">Ghi chú</label>
              <textarea id="d-note" className="input h-auto min-h-[72px] py-2" rows={3} value={editForm.note || ""} onChange={(e) => setEdit("note", e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setEditing(false);
                  setEditForm(selected);
                  setEditSubjectsText((selected.subjects || []).join(", "));
                }}
              >
                Hủy
              </button>
              <button type="submit" className="btn-primary" disabled={editSaving}>
                {editSaving ? "Đang lưu..." : "Lưu hồ sơ"}
              </button>
            </div>
          </form>
        )}
      </GlassSlideOverDrawer>

      <ConfirmDialog
        open={showDelete}
        title="Xóa nhân sự"
        message={selected ? `Xóa hồ sơ của ${selected.name}? Hành động này không thể hoàn tác.` : ""}
        onConfirm={removeSelected}
        onCancel={() => setShowDelete(false)}
        busy={deleting}
      />

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Thêm nhân sự" wide>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="c-name">Họ tên *</label>
            <input id="c-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="c-role">Vai trò *</label>
            <input id="c-role" className="input" required list="role-list" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Giáo viên / Trợ giảng / ..." />
            <datalist id="role-list">
              <option value="Giáo viên" />
              <option value="Trợ giảng" />
              <option value="Nhân sự bộ phận" />
              <option value="Quản lý" />
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="c-subjects">Môn dạy (phân tách bằng dấu phẩy)</label>
            <input id="c-subjects" className="input" value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)} placeholder="Toán, Văn, Anh văn" />
          </div>
          <div>
            <label className="label" htmlFor="c-phone">SĐT</label>
            <input id="c-phone" className="input" value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="c-email">Email</label>
            <input id="c-email" type="email" className="input" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="c-cccd">CCCD</label>
            <input id="c-cccd" className="input" value={form.cccd || ""} onChange={(e) => setForm({ ...form, cccd: e.target.value })} />
          </div>
          <div>
            <label className="label">Ngày bắt đầu</label>
            <VietnameseDatePicker value={form.startDate || ""} onChange={(v) => setForm({ ...form, startDate: v })} ariaLabel="Ngày bắt đầu" className="w-full" />
          </div>
          <div>
            <label className="label" htmlFor="c-status">Trạng thái</label>
            <input id="c-status" className="input" value={form.status || ""} onChange={(e) => setForm({ ...form, status: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="c-salary">Lương / buổi (đ)</label>
            <input id="c-salary" type="number" min={0} className="input" value={form.salaryPerSession ?? ""} onChange={(e) => setForm({ ...form, salaryPerSession: e.target.value ? Number(e.target.value) : null })} />
          </div>
          <div>
            <label className="label" htmlFor="c-fee">Phí quản lý (%) — lớp liên kết</label>
            <input id="c-fee" type="number" min={0} max={100} step="0.5" className="input" value={form.mgmtFeePercent ?? ""} onChange={(e) => setForm({ ...form, mgmtFeePercent: e.target.value ? Number(e.target.value) : null })} />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setShowCreate(false)}>Hủy</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Đang lưu..." : "Thêm nhân sự"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
