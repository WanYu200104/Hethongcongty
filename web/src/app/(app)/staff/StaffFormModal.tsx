"use client";

import { useEffect, useState } from "react";
import { apiFetch, Modal, toast } from "@/components/ui";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

/* Form nhân sự — đúng các trường của hệ gốc (StaffFormModal): vai trò chọn
   trong 4 giá trị, trạng thái chỉ "Đang làm việc"/"Đã nghỉ", "Môn dạy" là
   một chuỗi. */
export type StaffFormData = {
  id?: number;
  name: string;
  role: string;
  subject: string;
  phone: string;
  email: string;
  cccd: string;
  bankAccount: string;
  bankName: string;
  bankHolder: string;
  startDate: string;
  status: string;
  salaryPerSession: number | null;
  mgmtFeePercent: number | null;
  note: string;
};

export const EMPTY_STAFF_FORM: StaffFormData = {
  name: "",
  role: "Giáo viên",
  subject: "",
  phone: "",
  email: "",
  cccd: "",
  bankAccount: "",
  bankName: "",
  bankHolder: "",
  startDate: "",
  status: "Đang làm việc",
  salaryPerSession: null,
  mgmtFeePercent: null,
  note: "",
};

const ROLE_OPTIONS = ["Giáo viên", "Trợ giảng", "Nhân sự", "Quản lý"];
const STATUS_OPTIONS = ["Đang làm việc", "Đã nghỉ"];

export default function StaffFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: StaffFormData | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<StaffFormData>(initial ?? EMPTY_STAFF_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(initial ?? EMPTY_STAFF_FORM);
  }, [initial]);

  const set = <K extends keyof StaffFormData>(key: K, value: StaffFormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      // PUT /api/staff/:id yêu cầu FULL record — thiếu field sẽ bị blank.
      const payload = { ...form, name: form.name.trim() };
      if (initial?.id != null) {
        await apiFetch(`/api/staff/${initial.id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/api/staff", { method: "POST", body: JSON.stringify(payload) });
      }
      toast(initial?.id != null ? "Đã lưu hồ sơ nhân sự" : "Đã thêm nhân sự");
      onSaved();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Không lưu được nhân sự", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={initial?.id != null ? "Sửa thông tin nhân sự" : "Thêm nhân sự"} wide>
      <form onSubmit={save}>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="sf-name">Họ và tên *</label>
            <input id="sf-name" className="input" required value={form.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-role">Vai trò</label>
            <select id="sf-role" className="input" value={form.role} onChange={(e) => set("role", e.target.value)}>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sf-subject">Môn dạy</label>
            <input id="sf-subject" className="input" value={form.subject} onChange={(e) => set("subject", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-cccd">CCCD</label>
            <input id="sf-cccd" className="input" value={form.cccd} onChange={(e) => set("cccd", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-phone">SĐT</label>
            <input id="sf-phone" className="input" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-email">Email</label>
            <input id="sf-email" type="email" className="input" value={form.email} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div>
            <label className="label">Ngày bắt đầu làm việc</label>
            <VietnameseDatePicker value={form.startDate} onChange={(v) => set("startDate", v)} ariaLabel="Ngày bắt đầu làm việc" className="w-full" />
          </div>
          <div>
            <label className="label" htmlFor="sf-status">Trạng thái làm việc</label>
            <select id="sf-status" className="input" value={form.status} onChange={(e) => set("status", e.target.value)}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sf-salary">Lương mặc định/buổi (đ)</label>
            <input id="sf-salary" type="number" min={0} className="input" value={form.salaryPerSession ?? ""} onChange={(e) => set("salaryPerSession", e.target.value ? Number(e.target.value) : null)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-fee">Phí quản lý lớp liên kết (%) — trống nếu không áp dụng</label>
            <input id="sf-fee" type="number" min={0} max={100} step="0.5" className="input" value={form.mgmtFeePercent ?? ""} onChange={(e) => set("mgmtFeePercent", e.target.value ? Number(e.target.value) : null)} placeholder="10 hoặc 12.5" />
          </div>
        </div>
        <h3 className="mb-3 mt-6 text-[15px] font-semibold text-[var(--ink-primary)]">Thông tin chuyển khoản</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="sf-bank-acc">Số tài khoản</label>
            <input id="sf-bank-acc" className="input" value={form.bankAccount} onChange={(e) => set("bankAccount", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-bank-name">Tên ngân hàng</label>
            <input id="sf-bank-name" className="input" value={form.bankName} onChange={(e) => set("bankName", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-bank-holder">Tên chủ tài khoản</label>
            <input id="sf-bank-holder" className="input" value={form.bankHolder} onChange={(e) => set("bankHolder", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="sf-note">Ghi chú</label>
            <input id="sf-note" className="input" value={form.note} onChange={(e) => set("note", e.target.value)} />
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="submit" className="btn-primary" disabled={!form.name.trim() || saving}>
            {saving ? "Đang lưu..." : "Lưu nhân sự"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
