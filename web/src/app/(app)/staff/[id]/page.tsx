"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { apiFetch, EmptyState, Modal, Select, toast } from "@/components/ui";
import { formatVND } from "@/components/ui/format";
import { PageHeader, TableSkeleton } from "@/components/primitives";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import StaffFormModal, { type StaffFormData } from "../StaffFormModal";

export const dynamic = "force-dynamic";

const WEEKDAY_NAMES = ["", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

type StaffClass = {
  classId: number;
  className: string;
  weekday: number | null;
  startTime: string;
  endTime: string;
  roleInClass: string;
};

type Transfer = { id: number; date: string; amount: number; note: string };

type StaffDetail = {
  id: number;
  name: string;
  role: string;
  subject: string;
  subjects: string[];
  phone: string;
  email: string;
  cccd: string;
  bankAccount: string;
  bankName: string;
  bankHolder: string;
  startDate: string | null;
  status: string;
  salaryPerSession: number | null;
  mgmtFeePercent: number | null;
  note: string;
  classes: StaffClass[];
  transfers: Transfer[];
};

type SettlementRow = {
  classId: number;
  className: string;
  type: string;
  sessions: number;
  tuitionGross: number;
  mgmtFee: number;
  roomCost: number;
  teacherSalary: number;
  taSalary: number;
  amountDue: number;
};

type SettlementData = {
  staffId: number;
  staffName: string;
  month: string;
  rows: SettlementRow[];
  totals: { tuitionGross: number; mgmtFee: number; roomCost: number; teacherSalary: number; taSalary: number; amountDue: number };
  previousBalance: number;
  finalDue: number;
};

function currentMonthValue(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthKey(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Row({ label, value, tabular }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div className="grid grid-cols-[160px_1fr] gap-2 border-b border-[var(--border-subtle)] py-2.5 text-[15px] leading-[1.45] last:border-0">
      <span className="text-[var(--ink-muted)]">{label}</span>
      <span className={`font-medium text-[var(--ink-primary)] ${tabular ? "tabular-nums" : ""}`}>{value}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-[var(--ink-primary)]">{title}</h2>
      {children}
    </section>
  );
}

function Box({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-3 py-2">
      <p className="text-xs text-[var(--ink-muted)]">{label}</p>
      <p className={`tnum text-base font-semibold ${highlight ? "text-[#B3402A]" : "text-[var(--ink-primary)]"}`}>{value}</p>
    </div>
  );
}

function SettlementTable({ data, mgmtFeePercent }: { data: SettlementData; mgmtFeePercent: number | null }) {
  const hasSelfOpened = data.rows.some((r) => r.type === "Tự mở");
  return (
    <div>
      <div className="soft-panel overflow-x-auto rounded-[22px]">
        <table className="w-full min-w-[760px] text-[14px]">
          <thead>
            <tr className="border-b border-[var(--hairline)] text-left text-xs uppercase text-[var(--ink-muted)]">
              <th className="px-3 py-2.5 font-medium">Lớp</th>
              <th className="px-3 py-2.5 text-right font-medium">Buổi dạy</th>
              <th className="px-3 py-2.5 text-right font-medium">Học phí</th>
              <th className="px-3 py-2.5 text-right font-medium">
                Phí QL{mgmtFeePercent != null ? ` (${mgmtFeePercent}%)` : ""}
              </th>
              <th className="px-3 py-2.5 text-right font-medium">Tiền phòng</th>
              <th className="px-3 py-2.5 text-right font-medium">Lương GV</th>
              <th className="px-3 py-2.5 text-right font-medium">Lương TG</th>
              <th className="px-3 py-2.5 text-right font-medium">Cần đóng</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.classId} className="border-b border-[var(--hairline)] last:border-0">
                <td className="whitespace-nowrap px-3 py-2.5 font-medium">{r.className}</td>
                <td className="tnum px-3 py-2.5 text-right">{r.sessions}</td>
                <td className="tnum px-3 py-2.5 text-right">{formatVND(r.tuitionGross)}</td>
                <td className="tnum px-3 py-2.5 text-right">−{formatVND(r.mgmtFee)}</td>
                <td className="tnum px-3 py-2.5 text-right">−{formatVND(r.roomCost)}</td>
                <td className="tnum px-3 py-2.5 text-right">−{formatVND(r.teacherSalary)}</td>
                <td className="tnum px-3 py-2.5 text-right">−{formatVND(r.taSalary)}</td>
                <td className="tnum px-3 py-2.5 text-right font-medium">{formatVND(r.amountDue)}</td>
              </tr>
            ))}
            <tr className="bg-[var(--surface-subtle)] font-medium">
              <td className="px-3 py-2.5">Tổng tháng</td>
              <td className="px-3 py-2.5" />
              <td className="tnum px-3 py-2.5 text-right">{formatVND(data.totals.tuitionGross)}</td>
              <td className="tnum px-3 py-2.5 text-right">−{formatVND(data.totals.mgmtFee)}</td>
              <td className="tnum px-3 py-2.5 text-right">−{formatVND(data.totals.roomCost)}</td>
              <td className="tnum px-3 py-2.5 text-right">−{formatVND(data.totals.teacherSalary)}</td>
              <td className="tnum px-3 py-2.5 text-right">−{formatVND(data.totals.taSalary)}</td>
              <td className="tnum px-3 py-2.5 text-right">{formatVND(data.totals.amountDue)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-[1.45] text-[var(--ink-muted)]">
        Tiền phòng đã gồm VAT theo cài đặt. Số âm ở cột “Cần đóng” nghĩa là trung tâm còn phải trả cho giáo viên
        (lương hoặc tiền hoàn); số dư chuyển sang tháng sau. Không áp dụng tạm ứng.
        {hasSelfOpened &&
          " Dòng “chỉ lương”: lớp tự mở do trung tâm thu học phí và trả lương trực tiếp, hoặc lớp mà người này là giáo viên thứ hai — lương tính trong đối soát của chính giáo viên đó, không trừ vào đối soát của giáo viên phụ trách lớp liên kết."}
      </p>
    </div>
  );
}

function TransferFormModal({ staffId, onClose }: { staffId: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayStr());
  const [amount, setAmount] = useState(0);
  const [direction, setDirection] = useState<"nop" | "hoan">("nop");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (amount <= 0) return;
    setSaving(true);
    try {
      await apiFetch("/api/teacher-transfers", {
        method: "POST",
        body: JSON.stringify({ staffId, date, amount: direction === "nop" ? amount : -amount, note }),
      });
      queryClient.invalidateQueries({ queryKey: ["staff", staffId] });
      queryClient.invalidateQueries({ queryKey: ["settlement", staffId] });
      toast("Đã ghi nộp/hoàn tiền");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không ghi được khoản chuyển", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Ghi nộp/hoàn tiền đối soát">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label">Ngày</label>
          <VietnameseDatePicker value={date} onChange={setDate} ariaLabel="Ngày nộp hoàn" className="w-full" />
        </div>
        <div>
          <label className="label">Loại</label>
          <Select
            value={direction}
            options={[
              { value: "nop", label: "Giáo viên nộp cho trung tâm" },
              { value: "hoan", label: "Trung tâm hoàn cho giáo viên" },
            ]}
            onChange={(v) => setDirection(v as "nop" | "hoan")}
            ariaLabel="Loại"
          />
        </div>
        <div>
          <label className="label" htmlFor="tf-amount">Số tiền (đ)</label>
          <input id="tf-amount" type="number" min={0} className="input" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} />
        </div>
        <div>
          <label className="label" htmlFor="tf-note">Ghi chú</label>
          <input id="tf-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
        <button type="button" className="btn-primary" disabled={amount <= 0 || saving} onClick={save}>
          {saving ? "Đang lưu..." : "Lưu"}
        </button>
      </div>
    </Modal>
  );
}

export default function StaffDetailPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const id = Number(params.id);
  const [showEdit, setShowEdit] = useState(false);
  const [monthValue, setMonthValue] = useState<MonthValue>(currentMonthValue());
  const [showTransfer, setShowTransfer] = useState(false);
  const month = monthKey(monthValue);

  const { data, isPending } = useQuery({
    queryKey: ["staff", id],
    queryFn: () => apiFetch<StaffDetail>(`/api/staff/${id}`),
    placeholderData: keepPreviousData,
  });

  // Đối soát hiện cho mọi người có lớp dạy (kể cả lớp tự mở và giáo viên thứ
  // hai — lương của họ nằm trong đối soát của chính họ), không chỉ GV liên kết.
  const showSettlement =
    data != null &&
    (data.mgmtFeePercent != null || data.classes.some((c) => c.roleInClass !== "Trợ giảng"));

  const settlementQ = useQuery({
    queryKey: ["settlement", id, month],
    queryFn: () => apiFetch<SettlementData>(`/api/settlement?staffId=${id}&month=${month}`),
    enabled: showSettlement,
    placeholderData: keepPreviousData,
  });
  const settlement = settlementQ.data;

  const transferredThisMonth = (data?.transfers ?? [])
    .filter((t) => t.date.slice(0, 7) === month)
    .reduce((s, t) => s + t.amount, 0);
  const finalDue =
    settlement != null ? settlement.previousBalance + settlement.totals.amountDue - transferredThisMonth : null;

  if (isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Hồ sơ nhân sự" />
        <div className="card p-6"><TableSkeleton columns={[{ width: "w-1/3" }, { width: "w-2/3" }]} rows={8} /></div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Hồ sơ nhân sự" />
        <EmptyState
          title="Không tìm thấy nhân sự này."
          action={
            <Link href="/staff" className="text-[15px] font-medium text-[var(--ink-secondary)] underline">
              Quay lại danh sách nhân sự
            </Link>
          }
        />
      </div>
    );
  }

  const editInitial: StaffFormData = {
    id: data.id,
    name: data.name,
    role: data.role,
    subject: data.subject,
    phone: data.phone,
    email: data.email,
    cccd: data.cccd,
    bankAccount: data.bankAccount,
    bankName: data.bankName,
    bankHolder: data.bankHolder,
    startDate: data.startDate ?? "",
    status: data.status,
    salaryPerSession: data.salaryPerSession,
    mgmtFeePercent: data.mgmtFeePercent,
    note: data.note,
  };

  return (
    <div className="space-y-6">
      <Link href="/staff" className="inline-block text-[15px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline">
        ‹ Nhân sự
      </Link>

      <PageHeader
        title={data.name.toUpperCase()}
        actions={
          <button type="button" className="btn-primary" onClick={() => setShowEdit(true)}>
            Sửa thông tin
          </button>
        }
      />

      <div className="card space-y-6 p-6">
        <Section title="Thông tin cá nhân">
          <Row label="Vai trò" value={data.role || "—"} />
          <Row label="Môn dạy" value={data.subjects.length ? data.subjects.join(", ") : data.subject || "—"} />
          <Row label="CCCD" value={data.cccd || "—"} tabular />
          <Row label="Email" value={data.email || "—"} />
          <Row label="Ngày bắt đầu làm việc" value={fmtDate(data.startDate)} />
          <Row label="Trạng thái làm việc" value={data.status || "—"} />
        </Section>
        <Section title="Thông tin chuyển khoản">
          <Row label="Số tài khoản" value={data.bankAccount || "—"} tabular />
          <Row label="Tên ngân hàng" value={data.bankName || "—"} />
          <Row label="Tên chủ tài khoản" value={data.bankHolder || "—"} />
        </Section>
        {data.note && <p className="text-[14px] text-[var(--ink-muted)]">Ghi chú: {data.note}</p>}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-[var(--ink-primary)]">Lớp phụ trách</h2>
        <div className="soft-panel overflow-x-auto rounded-[22px]">
          <table className="w-full min-w-[520px] text-[14px]">
            <thead>
              <tr className="border-b border-[var(--hairline)] text-left text-xs uppercase text-[var(--ink-muted)]">
                <th className="px-4 py-2.5 font-medium">Lớp</th>
                <th className="px-4 py-2.5 font-medium">Thứ</th>
                <th className="px-4 py-2.5 font-medium">Giờ học</th>
                <th className="px-4 py-2.5 font-medium">Vai trò trong lớp</th>
              </tr>
            </thead>
            <tbody>
              {data.classes.map((c, i) => (
                <tr key={`${c.classId}-${i}`} className="border-b border-[var(--hairline)] last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 font-medium">{c.className}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{c.weekday != null ? WEEKDAY_NAMES[c.weekday] : "—"}</td>
                  <td className="tnum whitespace-nowrap px-4 py-2.5">{c.startTime && c.endTime ? `${c.startTime}–${c.endTime}` : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{c.roleInClass}</td>
                </tr>
              ))}
              {data.classes.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-2.5 text-[var(--ink-muted)]">Chưa phụ trách lớp nào.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showSettlement && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              {data.mgmtFeePercent != null ? "Đối soát lớp liên kết" : "Đối soát lương"}
            </h2>
            <div className="ml-auto flex items-center gap-2">
              <GlassMonthStepper value={monthValue} onChange={setMonthValue} />
              <Link href="/settlement" className="btn-ghost">Mở trang đối soát</Link>
              <button type="button" className="btn-primary" onClick={() => setShowTransfer(true)}>
                Ghi nộp/hoàn tiền
              </button>
            </div>
          </div>
          {settlement ? (
            <>
              <SettlementTable data={settlement} mgmtFeePercent={data.mgmtFeePercent} />
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Box label="Dư nợ tháng trước chuyển sang" value={formatVND(settlement.previousBalance)} />
                <Box label="Cần đóng tháng này" value={formatVND(settlement.totals.amountDue)} />
                <Box label="Đã nộp/hoàn trong tháng" value={formatVND(transferredThisMonth)} />
                <Box
                  label={finalDue != null && finalDue >= 0 ? "Tổng còn phải đóng" : "Trung tâm hoàn lại"}
                  value={formatVND(Math.abs(finalDue ?? 0))}
                  highlight={finalDue !== 0}
                />
              </div>
            </>
          ) : (
            <p className="text-[14px] text-[var(--ink-muted)]">Đang tính đối soát…</p>
          )}
        </section>
      )}

      {showEdit && (
        <StaffFormModal
          initial={editInitial}
          onClose={() => setShowEdit(false)}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ["staff", id] })}
        />
      )}
      {showTransfer && <TransferFormModal staffId={id} onClose={() => setShowTransfer(false)} />}
    </div>
  );
}
