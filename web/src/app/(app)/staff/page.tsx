"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, EmptyState, Modal, Select, toast } from "@/components/ui";
import {
  DataTable,
  FilterBar,
  formatVND,
  PageHeader,
  StatusDot,
  TableSkeleton,
  TD,
  TH,
  THead,
  TR,
} from "@/components/primitives";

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

function statusTone(status?: string | null): "positive" | "warning" | "danger" | "neutral" {
  if (status === "Đang làm việc") return "positive";
  if (status === "Đã nghỉ") return "danger";
  if (status === "Tạm nghỉ") return "warning";
  return "neutral";
}

export default function StaffListPage() {
  const router = useRouter();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<Staff>(EMPTY_FORM);
  const [subjectsText, setSubjectsText] = useState("");
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      setStaff(await apiFetch<Staff[]>("/api/staff"));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không tải được danh sách nhân sự", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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

  const roles = useMemo(
    () => Array.from(new Set(staff.map((s) => s.role).filter(Boolean))),
    [staff],
  );

  const filtered = staff.filter((s) => {
    const hay = `${s.name} ${s.role} ${(s.subjects || []).join(" ")} ${s.phone || ""}`.toLowerCase();
    return (!q || hay.includes(q.toLowerCase())) && (!roleFilter || s.role === roleFilter);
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
      await apiFetch("/api/staff", { method: "POST", body: JSON.stringify(payload) });
      toast("Đã thêm nhân sự");
      setShowCreate(false);
      setForm(EMPTY_FORM);
      setSubjectsText("");
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không thêm được nhân sự", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Nhân sự"
        actions={
          <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
            Thêm nhân sự
          </button>
        }
      />

      <FilterBar>
        <input
          ref={searchRef}
          className="input max-w-xs"
          placeholder="Tìm theo tên, môn dạy, SĐT…  ( / )"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="w-56">
          <Select
            value={roleFilter}
            options={[{ value: "", label: "Tất cả vai trò" }, ...roles.map((r) => ({ value: r, label: r }))]}
            onChange={(v) => setRoleFilter(String(v))}
            ariaLabel="Lọc theo vai trò"
          />
        </div>
      </FilterBar>

      {loading ? (
        <TableSkeleton columns={[{ width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }]} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Chưa có nhân sự nào"
          hint={q || roleFilter ? "Thử đổi từ khóa tìm kiếm." : "Bấm “Thêm nhân sự” để tạo hồ sơ đầu tiên."}
        />
      ) : (
        <div className="card overflow-hidden">
        <DataTable>
          <THead>
            <TR>
              <TH>Họ tên</TH>
              <TH>Vai trò &amp; môn dạy</TH>
              <TH align="right">Lương &amp; phí quản lý</TH>
              <TH>Trạng thái</TH>
            </TR>
          </THead>
          <tbody>
            {filtered.map((s) => (
              <TR key={s.id} onClick={() => router.push(`/staff/${s.id}`)}>
                <TD>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-[13px] text-[var(--ink-muted)]">
                    {[s.email, s.phone].filter(Boolean).join(" · ") || "—"}
                  </div>
                </TD>
                <TD>
                  <div>{s.role || "—"}</div>
                  <div className="text-[13px] text-[var(--ink-muted)]">
                    {(s.subjects || []).join(", ") || "—"}
                  </div>
                </TD>
                <TD align="right">
                  <div className="tabular-nums">
                    {s.salaryPerSession != null ? `${formatVND(s.salaryPerSession)}/buổi` : "—"}
                  </div>
                  <div className="text-[13px] tabular-nums text-[var(--ink-muted)]">
                    {s.mgmtFeePercent != null ? `Phí quản lý ${s.mgmtFeePercent}%` : ""}
                  </div>
                </TD>
                <TD>
                  <span className="inline-flex items-center gap-2">
                    <StatusDot tone={statusTone(s.status)} />
                    {s.status || "—"}
                  </span>
                </TD>
              </TR>
            ))}
          </tbody>
        </DataTable>
        </div>
      )}
      {!loading && filtered.length > 0 && (
        <p className="text-[13px] tabular-nums text-[var(--ink-muted)]">
          Tổng: {filtered.length} nhân sự
        </p>
      )}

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
            <label className="label" htmlFor="c-start">Ngày bắt đầu</label>
            <input id="c-start" type="date" className="input" value={form.startDate || ""} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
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
