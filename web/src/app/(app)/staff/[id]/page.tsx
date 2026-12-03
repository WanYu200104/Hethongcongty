"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, ConfirmDialog, formatMoney, Spinner, toast } from "@/components/ui";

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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[160px_1fr] gap-2 border-b border-brand-100 py-2 text-sm last:border-0 dark:border-brand-800/60">
      <span className="text-stone-500 dark:text-stone-400">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

export default function StaffDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const [staff, setStaff] = useState<Staff | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Staff | null>(null);
  const [subjectsText, setSubjectsText] = useState("");
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const data = await apiFetch<Staff>(`/api/staff/${id}`);
        setStaff(data);
        setForm(data);
        setSubjectsText((data.subjects || []).join(", "));
      } catch (e) {
        toast(e instanceof Error ? e.message : "Không tải được hồ sơ nhân sự", "error");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <Spinner label="Đang tải hồ sơ nhân sự..." />;
  if (!staff || !form) {
    return (
      <div className="card p-6">
        <p className="text-sm">Không tìm thấy nhân sự này.</p>
        <Link href="/staff" className="mt-3 inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
          ← Quay lại danh sách nhân sự
        </Link>
      </div>
    );
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // PUT /api/staff/:id yêu cầu FULL record — thiếu field sẽ bị blank.
      const payload: Staff = {
        ...form,
        subjects: subjectsText.split(",").map((x) => x.trim()).filter(Boolean),
      };
      const updated = await apiFetch<Staff>(`/api/staff/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setStaff(updated);
      setForm(updated);
      setSubjectsText((updated.subjects || []).join(", "));
      setEditing(false);
      toast("Đã lưu hồ sơ nhân sự");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không lưu được hồ sơ", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await apiFetch(`/api/staff/${id}`, { method: "DELETE" });
      toast("Đã xóa nhân sự");
      router.push("/staff");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không xóa được nhân sự", "error");
    } finally {
      setDeleting(false);
      setShowDelete(false);
    }
  };

  const set = <K extends keyof Staff>(key: K, value: Staff[K]) => setForm({ ...form, [key]: value });

  return (
    <div>
      <Link href="/staff" className="mb-3 inline-block text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
        ← Danh sách nhân sự
      </Link>

      {/* Header hồ sơ: CHỈ tên người, in hoa */}
      <h1 className="mb-4 text-2xl font-bold uppercase tracking-wide">{staff.name}</h1>

      {!editing ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="mb-2 text-base font-semibold">Thông tin cá nhân</h2>
            <Row label="Vai trò" value={staff.role || "—"} />
            <Row label="Môn dạy" value={(staff.subjects || []).join(", ") || "—"} />
            <Row label="CCCD" value={staff.cccd || "—"} />
            <Row label="Email" value={staff.email || "—"} />
            <Row label="SĐT" value={staff.phone || "—"} />
            <Row label="Ngày bắt đầu" value={staff.startDate || "—"} />
            <Row label="Trạng thái" value={staff.status || "—"} />
            {staff.note && <Row label="Ghi chú" value={staff.note} />}
          </div>
          <div className="space-y-4">
            <div className="card p-5">
              <h2 className="mb-2 text-base font-semibold">Thông tin chuyển khoản</h2>
              <Row label="Số tài khoản" value={staff.bankAccount || "—"} />
              <Row label="Tên ngân hàng" value={staff.bankName || "—"} />
              <Row label="Tên chủ tài khoản" value={staff.bankHolder || "—"} />
            </div>
            <div className="card p-5">
              <h2 className="mb-2 text-base font-semibold">Lương và phí quản lý</h2>
              <Row label="Lương / buổi" value={staff.salaryPerSession != null ? formatMoney(staff.salaryPerSession) : "—"} />
              <Row label="Phí quản lý (lớp liên kết)" value={staff.mgmtFeePercent != null ? `${staff.mgmtFeePercent}%` : "—"} />
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-primary" onClick={() => setEditing(true)}>
                Sửa hồ sơ
              </button>
              <button type="button" className="btn-ghost" onClick={() => setShowDelete(true)}>
                Xóa nhân sự
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={save} className="card p-5">
          <h2 className="mb-4 text-base font-semibold">Sửa hồ sơ</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="label" htmlFor="e-name">Họ tên *</label>
              <input id="e-name" className="input" required value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-role">Vai trò *</label>
              <input id="e-role" className="input" required list="role-list" value={form.role} onChange={(e) => set("role", e.target.value)} />
              <datalist id="role-list">
                <option value="Giáo viên" />
                <option value="Trợ giảng" />
                <option value="Nhân sự bộ phận" />
                <option value="Quản lý" />
              </datalist>
            </div>
            <div>
              <label className="label" htmlFor="e-subjects">Môn dạy (phân tách bằng dấu phẩy)</label>
              <input id="e-subjects" className="input" value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-cccd">CCCD</label>
              <input id="e-cccd" className="input" value={form.cccd || ""} onChange={(e) => set("cccd", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-email">Email</label>
              <input id="e-email" type="email" className="input" value={form.email || ""} onChange={(e) => set("email", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-phone">SĐT</label>
              <input id="e-phone" className="input" value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-start">Ngày bắt đầu</label>
              <input id="e-start" type="date" className="input" value={form.startDate || ""} onChange={(e) => set("startDate", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-status">Trạng thái</label>
              <input id="e-status" className="input" value={form.status || ""} onChange={(e) => set("status", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-salary">Lương / buổi (đ)</label>
              <input id="e-salary" type="number" min={0} className="input" value={form.salaryPerSession ?? ""} onChange={(e) => set("salaryPerSession", e.target.value ? Number(e.target.value) : null)} />
            </div>
            <div>
              <label className="label" htmlFor="e-fee">Phí quản lý (%) — lớp liên kết</label>
              <input id="e-fee" type="number" min={0} max={100} step="0.5" className="input" value={form.mgmtFeePercent ?? ""} onChange={(e) => set("mgmtFeePercent", e.target.value ? Number(e.target.value) : null)} />
            </div>
          </div>
          <h3 className="mb-3 mt-6 text-sm font-semibold">Thông tin chuyển khoản</h3>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="label" htmlFor="e-bank-acc">Số tài khoản</label>
              <input id="e-bank-acc" className="input" value={form.bankAccount || ""} onChange={(e) => set("bankAccount", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-bank-name">Tên ngân hàng</label>
              <input id="e-bank-name" className="input" value={form.bankName || ""} onChange={(e) => set("bankName", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="e-bank-holder">Tên chủ tài khoản</label>
              <input id="e-bank-holder" className="input" value={form.bankHolder || ""} onChange={(e) => set("bankHolder", e.target.value)} />
            </div>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="e-note">Ghi chú</label>
            <textarea id="e-note" className="input" rows={3} value={form.note || ""} onChange={(e) => set("note", e.target.value)} />
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => { setEditing(false); setForm(staff); setSubjectsText((staff.subjects || []).join(", ")); }}>
              Hủy
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Đang lưu..." : "Lưu hồ sơ"}</button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={showDelete}
        title="Xóa nhân sự"
        message={`Xóa hồ sơ của ${staff.name}? Hành động này không thể hoàn tác.`}
        onConfirm={remove}
        onCancel={() => setShowDelete(false)}
        busy={deleting}
      />
    </div>
  );
}
