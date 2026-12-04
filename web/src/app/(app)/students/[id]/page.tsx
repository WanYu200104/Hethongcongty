"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, Select } from "@/components/ui";
import { DataTable, THead, TR, TH, TD, VietnameseMonthPicker, type MonthValue } from "@/components/primitives";
import { formatVND } from "@/components/ui/format";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import MonthPickerInput from "@/components/ui/MonthPickerInput";
import { PAYMENT_METHODS } from "@/lib/constants";

export const dynamic = "force-dynamic";

function monthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}
function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return `Tháng ${mo}/${y}`;
}
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function nowMonth(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

type MonthRow = { month: string; sessions: number; pricePerSession: number; due: number; discount: number; allocated: number; remaining: number };
type TransferOut = { id: number; date: string; amount: number; kind: string; note: string; toEnrollmentId: number; toStudentId: number; toStudentName: string; toClassId: number; toClassName: string; targetUsedAmount: number };
type TransferIn = { id: number; date: string; amount: number; kind: string; note: string; fromEnrollmentId: number; fromStudentId: number; fromStudentName: string; fromClassId: number; fromClassName: string };
type PaymentRow = { id: number; date: string; amount: number; method: string; note: string; invoiceIssued: boolean };
type RefundRow = { id: number; date: string; amount: number; note: string };
type DiscountRow = { id: number; kind: string; value: number; startMonth: string; endMonth: string | null; reason: string };
type SessionRow = { date: string; startTime: string; endTime: string; online: boolean; cancelledByHoliday: boolean; isMakeup: boolean; attendance: string; attendanceNote: string };
type Enrollment = {
  id: number; classId: number; className: string; classType: string; status: string;
  startDate: string | null; endDate: string | null; reservedFrom: string | null; note: string;
  months: MonthRow[]; totalDue: number; totalPaid: number; totalRefunded: number;
  totalTransferredOut: number; totalTransferredIn: number; hasTransferOut: boolean; hasTransferIn: boolean;
  balance: number; transfersOut: TransferOut[]; transfersIn: TransferIn[];
  payments: PaymentRow[]; refunds: RefundRow[]; discounts: DiscountRow[]; sessions: SessionRow[];
};
type StudentDetail = {
  id: number; code: string; name: string; school: string; phone: string; parentName: string; parentPhone: string;
  address: string; status: string; note: string; throughMonth: string; enrollments: Enrollment[];
};
type ClassOption = { id: number; name: string };

const ATT_OPTIONS = [
  { value: "", label: "Chưa điểm danh" },
  { value: "present", label: "Có mặt" },
  { value: "excused", label: "Vắng có phép" },
  { value: "unexcused", label: "Vắng không phép" },
  { value: "online", label: "Vắng offline, học online" },
];

export default function StudentProfilePage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [throughMonth, setThroughMonth] = useState<MonthValue>(nowMonth);
  const [showEdit, setShowEdit] = useState(false);
  const [payTarget, setPayTarget] = useState<{ enrollment: Enrollment; payment?: PaymentRow } | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ enrollment: Enrollment; transfer?: TransferOut } | null>(null);
  const [refundTarget, setRefundTarget] = useState<{ enrollment: Enrollment; refund?: RefundRow } | null>(null);
  const [discountTarget, setDiscountTarget] = useState<Enrollment | null>(null);
  const [deleteTransfer, setDeleteTransfer] = useState<{ enrollment: Enrollment; transfer: TransferOut } | null>(null);

  const detailQ = useQuery({
    queryKey: ["student-detail", id, monthStr(throughMonth)],
    queryFn: () => apiFetch<StudentDetail>(`/api/students/${id}?throughMonth=${monthStr(throughMonth)}`),
    placeholderData: keepPreviousData,
  });
  const classesQ = useQuery({
    queryKey: ["classes"],
    queryFn: () => apiFetch<ClassOption[]>("/api/classes").catch(() => [] as ClassOption[]),
    placeholderData: keepPreviousData,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["student-detail", id] });

  const attMut = useMutation({
    mutationFn: (args: { enrollmentId: number; date: string; status: string }) =>
      apiFetch("/api/attendance/one", { method: "POST", body: JSON.stringify(args) }),
    onSuccess: refresh,
  });
  const deletePaymentMut = useMutation({
    mutationFn: (pid: number) => apiFetch(`/api/payments/${pid}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const deleteRefundMut = useMutation({
    mutationFn: (rid: number) => apiFetch(`/api/refunds/${rid}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const deleteDiscountMut = useMutation({
    mutationFn: (did: number) => apiFetch(`/api/discounts/${did}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const deleteTransferMut = useMutation({
    mutationFn: (tid: number) => apiFetch(`/api/transfers/${tid}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      setDeleteTransfer(null);
    },
  });

  const detail = detailQ.data;
  const enrollments = useMemo(() => detail?.enrollments ?? [], [detail]);

  if (detailQ.isPending) return <p className="text-sm text-[var(--ink-muted)]">Đang tải hồ sơ học sinh…</p>;
  if (!detail) return <p className="text-sm text-[var(--ink-muted)]">Không tìm thấy học sinh.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost px-2" onClick={() => router.back()}>
          ‹ Quay lại
        </button>
        <h1 className="text-lg font-semibold text-[var(--ink-primary)]">
          {detail.name} <span className="text-sm font-normal text-[var(--ink-muted)]">{detail.code}</span>
        </h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-sm text-[var(--ink-muted)]">Xem sổ đến tháng</span>
          <VietnameseMonthPicker value={throughMonth} onChange={setThroughMonth} />
          <button type="button" className="btn-secondary" onClick={() => setShowEdit(true)}>
            Sửa thông tin
          </button>
        </div>
      </div>

      <div className="card p-4">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-[var(--ink-muted)]">Họ và tên</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.name}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">Mã học sinh</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.code}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">Trường</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.school || "—"}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">SĐT học sinh</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.phone || "—"}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">Họ và tên phụ huynh</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.parentName || "—"}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">SĐT phụ huynh</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.parentPhone || "—"}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">Địa chỉ</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.address || "—"}</dd></div>
          <div><dt className="text-[var(--ink-muted)]">Tình trạng</dt><dd className="font-medium text-[var(--ink-primary)]">{detail.status}</dd></div>
        </dl>
        {enrollments.length === 1 && (
          <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-[var(--ink-muted)]">Ngày bắt đầu học</dt><dd className="font-medium text-[var(--ink-primary)]">{fmtDate(enrollments[0].startDate)}</dd></div>
            <div><dt className="text-[var(--ink-muted)]">Ngày nghỉ học</dt><dd className="font-medium text-[var(--ink-primary)]">{enrollments[0].endDate ? fmtDate(enrollments[0].endDate) : "—"}</dd></div>
          </dl>
        )}
        {enrollments.length > 1 && (
          <div className="mt-2 space-y-1 text-sm text-[var(--ink-primary)]">
            {enrollments.map((e) => (
              <p key={e.id}>
                Lớp {e.className}: bắt đầu {fmtDate(e.startDate)}
                {e.endDate ? `, nghỉ từ ${fmtDate(e.endDate)}` : ""}
                {e.reservedFrom ? `, bảo lưu từ ${fmtDate(e.reservedFrom)}` : ""} — {e.status}
              </p>
            ))}
          </div>
        )}
        {detail.note && <p className="mt-2 text-sm text-[var(--ink-muted)]">Ghi chú: {detail.note}</p>}
      </div>

      {enrollments.map((enr) => (
        <EnrollmentCard
          key={enr.id}
          enr={enr}
          onPay={() => setPayTarget({ enrollment: enr })}
          onEditPay={(p) => setPayTarget({ enrollment: enr, payment: p })}
          onDeletePay={(p) => {
            if (window.confirm(`Xóa khoản đóng ${formatVND(p.amount)} ngày ${fmtDate(p.date)}?`)) deletePaymentMut.mutate(p.id);
          }}
          onTransfer={() => setTransferTarget({ enrollment: enr })}
          onEditTransfer={(t) => setTransferTarget({ enrollment: enr, transfer: t })}
          onDeleteTransfer={(t) => setDeleteTransfer({ enrollment: enr, transfer: t })}
          onDiscount={() => setDiscountTarget(enr)}
          onDeleteDiscount={(d) => {
            if (window.confirm("Xóa ưu đãi này?")) deleteDiscountMut.mutate(d.id);
          }}
          onRefund={() => setRefundTarget({ enrollment: enr })}
          onEditRefund={(r) => setRefundTarget({ enrollment: enr, refund: r })}
          onDeleteRefund={(r) => {
            if (window.confirm(`Xóa khoản hoàn ${formatVND(r.amount)} ngày ${fmtDate(r.date)}?`)) deleteRefundMut.mutate(r.id);
          }}
          onMark={(date, status) => attMut.mutate({ enrollmentId: enr.id, date, status })}
        />
      ))}

      {showEdit && (
        <EditStudentModal
          detail={detail}
          classes={classesQ.data ?? []}
          onClose={() => setShowEdit(false)}
          onSaved={() => {
            refresh();
            setShowEdit(false);
          }}
        />
      )}
      {payTarget && (
        <PaymentModal
          enrollment={payTarget.enrollment}
          payment={payTarget.payment}
          onClose={() => setPayTarget(null)}
          onSaved={() => {
            refresh();
            setPayTarget(null);
          }}
        />
      )}
      {transferTarget && (
        <TransferModal
          enrollment={transferTarget.enrollment}
          transfer={transferTarget.transfer}
          classes={classesQ.data ?? []}
          onClose={() => setTransferTarget(null)}
          onSaved={() => {
            refresh();
            setTransferTarget(null);
          }}
        />
      )}
      {refundTarget && (
        <RefundModal
          enrollment={refundTarget.enrollment}
          refund={refundTarget.refund}
          onClose={() => setRefundTarget(null)}
          onSaved={() => {
            refresh();
            setRefundTarget(null);
          }}
        />
      )}
      {discountTarget && (
        <DiscountModal
          enrollment={discountTarget}
          onClose={() => setDiscountTarget(null)}
          onSaved={() => {
            refresh();
            setDiscountTarget(null);
          }}
        />
      )}
      {deleteTransfer && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={() => setDeleteTransfer(null)}>
          <div className="soft-panel my-8 w-full max-w-lg rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal="true" aria-label="Xác nhận xóa khoản chuyển">
            <h2 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Xóa khoản chuyển học phí</h2>
            <p className="text-sm text-[var(--ink-primary)]">
              Xóa khoản chuyển {formatVND(deleteTransfer.transfer.amount)} ngày {fmtDate(deleteTransfer.transfer.date)}?
            </p>
            {deleteTransfer.transfer.targetUsedAmount > 0 && (
              <p className="mt-2 text-sm text-[var(--danger)]">
                Bên nhận đã dùng {formatVND(deleteTransfer.transfer.targetUsedAmount)} trong số tiền chuyển; khoản
                chuyển vẫn được hoàn tác nhưng số tiền này sẽ thành nợ của bên nhận.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setDeleteTransfer(null)}>
                Hủy
              </button>
              <button type="button" className="btn-primary" disabled={deleteTransferMut.isPending} onClick={() => deleteTransferMut.mutate(deleteTransfer.transfer.id)}>
                {deleteTransferMut.isPending ? "Đang xóa…" : "Xóa khoản chuyển"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EnrollmentCard({
  enr, onPay, onEditPay, onDeletePay, onTransfer, onEditTransfer, onDeleteTransfer,
  onDiscount, onDeleteDiscount, onRefund, onEditRefund, onDeleteRefund, onMark,
}: {
  enr: Enrollment;
  onPay: () => void;
  onEditPay: (p: PaymentRow) => void;
  onDeletePay: (p: PaymentRow) => void;
  onTransfer: () => void;
  onEditTransfer: (t: TransferOut) => void;
  onDeleteTransfer: (t: TransferOut) => void;
  onDiscount: () => void;
  onDeleteDiscount: (d: DiscountRow) => void;
  onRefund: () => void;
  onEditRefund: (r: RefundRow) => void;
  onDeleteRefund: (r: RefundRow) => void;
  onMark: (date: string, status: string) => void;
}) {
  const router = useRouter();
  const locked = enr.hasTransferOut || enr.hasTransferIn;
  const stats: { label: string; value: string; tone?: string }[] = [
    { label: "Tổng phải đóng", value: formatVND(enr.totalDue) },
    { label: "Đã đóng", value: formatVND(enr.totalPaid) },
    { label: "Đã hoàn", value: formatVND(enr.totalRefunded) },
    enr.balance >= 0
      ? { label: "Dư chuyển tháng sau", value: formatVND(enr.balance) }
      : { label: "Còn nợ", value: formatVND(-enr.balance), tone: "text-[var(--danger)]" },
  ];
  if (enr.totalTransferredOut > 0) stats.push({ label: "Đã chuyển học phí đi", value: formatVND(enr.totalTransferredOut) });
  if (enr.totalTransferredIn > 0) stats.push({ label: "Nhận chuyển học phí đến", value: formatVND(enr.totalTransferredIn) });

  return (
    <section className="card space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="text-[16px] font-semibold text-[var(--accent-soft-ink)]" onClick={() => router.push(`/classes/${enr.classId}`)}>
          {enr.className}
        </button>
        <span className="rounded bg-[var(--badge-linked-bg)] px-1.5 py-0.5 text-xs font-medium text-[var(--badge-linked-text)]">{enr.classType}</span>
        <span className="text-sm text-[var(--ink-muted)]">{enr.status}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={onPay}>Thu tiền</button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={onTransfer} title={locked ? "Ghi danh này đã chuyển/nhận học phí nên không được chuyển tiếp, bảo lưu hay hoàn phí nữa" : undefined}>
            Chuyển học phí
          </button>
          <button type="button" className="btn-secondary" onClick={onDiscount}>Giảm giá</button>
          <button type="button" className="btn-secondary" disabled={locked} onClick={onRefund} title={locked ? "Ghi danh này đã chuyển/nhận học phí nên không được chuyển tiếp, bảo lưu hay hoàn phí nữa" : undefined}>
            Hoàn phí
          </button>
        </div>
      </div>
      {locked && (
        <p className="text-xs text-[var(--ink-muted)]">
          Ghi danh này đã chuyển/nhận học phí nên không được chuyển tiếp, bảo lưu hay hoàn phí nữa.
        </p>
      )}

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="text-[var(--ink-muted)]">Lớp</dt><dd className="font-medium text-[var(--ink-primary)]">{enr.className}</dd></div>
        <div><dt className="text-[var(--ink-muted)]">Loại hình</dt><dd className="font-medium text-[var(--ink-primary)]">{enr.classType}</dd></div>
        <div><dt className="text-[var(--ink-muted)]">Tình trạng</dt><dd className="font-medium text-[var(--ink-primary)]">{enr.status}</dd></div>
        <div><dt className="text-[var(--ink-muted)]">Ngày bắt đầu học</dt><dd className="font-medium text-[var(--ink-primary)]">{fmtDate(enr.startDate)}</dd></div>
        <div><dt className="text-[var(--ink-muted)]">Ngày nghỉ học</dt><dd className="font-medium text-[var(--ink-primary)]">{enr.endDate ? fmtDate(enr.endDate) : "—"}</dd></div>
        {enr.reservedFrom && (
          <div><dt className="text-[var(--ink-muted)]">Bảo lưu từ ngày</dt><dd className="font-medium text-[var(--ink-primary)]">{fmtDate(enr.reservedFrom)}</dd></div>
        )}
        {enr.note && (
          <div><dt className="text-[var(--ink-muted)]">Ghi chú ghi danh</dt><dd className="font-medium text-[var(--ink-primary)]">{enr.note}</dd></div>
        )}
      </dl>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="rounded-[16px] border border-[var(--border-subtle)] p-3">
            <p className="text-xs text-[var(--ink-muted)]">{s.label}</p>
            <p className={`mt-1 whitespace-nowrap text-[15px] font-semibold ${s.tone ?? "text-[var(--ink-primary)]"}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Sổ học phí</h3>
        <div className="overflow-x-auto">
          <DataTable>
            <THead>
              <TR>
                <TH>Tháng</TH>
                <TH align="right">Buổi</TH>
                <TH align="right">Đơn giá/buổi</TH>
                <TH align="right">Phải đóng</TH>
                <TH align="right">Giảm</TH>
                <TH align="right">Đã phân bổ</TH>
                <TH align="right">Còn nợ</TH>
              </TR>
            </THead>
            <tbody>
              {enr.months.map((mo) => (
                <TR key={mo.month}>
                  <TD className="font-medium whitespace-nowrap">{monthLabel(mo.month)}</TD>
                  <TD align="right" className="tabular-nums">{mo.sessions}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(mo.pricePerSession)}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(mo.due)}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(mo.discount)}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(mo.allocated)}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(mo.remaining)}</TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>

      {enr.discounts.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Ưu đãi</h3>
          <ul className="space-y-1 text-sm">
            {enr.discounts.map((d) => (
              <li key={d.id} className="flex flex-wrap items-baseline gap-2">
                <span>
                  {d.kind === "percent" ? `Giảm ${d.value}%` : `Giảm ${formatVND(d.value)}/tháng`}
                  {d.startMonth ? ` từ ${monthLabel(d.startMonth)}` : ""}
                  {d.endMonth ? ` đến ${monthLabel(d.endMonth)}` : " (dài hạn)"}
                  {d.reason ? ` — ${d.reason}` : ""}
                </span>
                <button type="button" className="text-xs text-[var(--danger)]" onClick={() => onDeleteDiscount(d)}>
                  Xóa
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Lịch sử đóng tiền</h3>
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn-ghost px-2 text-sm" onClick={onPay}>+ Đóng thêm tiền</button>
            <button type="button" className="btn-ghost px-2 text-sm" disabled={locked} onClick={onTransfer}>+ Chuyển học phí</button>
            <button type="button" className="btn-ghost px-2 text-sm" disabled={locked} onClick={onRefund}>+ Ghi hoàn phí</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <DataTable>
            <THead>
              <TR>
                <TH>Ngày đóng</TH>
                <TH align="right">Số tiền</TH>
                <TH>Hình thức</TH>
                <TH>Hóa đơn</TH>
                <TH>Ghi chú</TH>
                <TH>{""}</TH>
              </TR>
            </THead>
            <tbody>
              {enr.payments.map((p) => (
                <TR key={p.id}>
                  <TD className="whitespace-nowrap">{fmtDate(p.date)}</TD>
                  <TD align="right" className="tabular-nums">{formatVND(p.amount)}</TD>
                  <TD className="whitespace-nowrap">{p.method}</TD>
                  <TD className="whitespace-nowrap">{p.invoiceIssued ? "Đã xuất" : "—"}</TD>
                  <TD className="text-[var(--ink-muted)]"><span className="block max-w-[300px]">{p.note}</span></TD>
                  <TD align="right" className="whitespace-nowrap">
                    <button type="button" className="mr-2 text-sm text-[var(--accent-soft-ink)]" onClick={() => onEditPay(p)}>
                      Sửa
                    </button>
                    <button type="button" className="text-sm text-[var(--danger)]" onClick={() => onDeletePay(p)}>
                      Xóa
                    </button>
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
          {enr.payments.length === 0 && <p className="p-3 text-sm text-[var(--ink-muted)]">Chưa có khoản đóng nào.</p>}
        </div>
      </div>

      {(enr.transfersOut.length > 0 || enr.transfersIn.length > 0) && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Chuyển học phí</h3>
          <ul className="space-y-1 text-sm">
            {enr.transfersOut.map((t) => (
              <li key={`out-${t.id}`} className="flex flex-wrap items-baseline gap-2">
                <span>
                  {fmtDate(t.date)} — chuyển đi {formatVND(t.amount)} sang {t.toStudentName || "học sinh khác"}
                  {t.toClassName ? ` · lớp ${t.toClassName}` : ""} ({t.kind === "class" ? "chuyển lớp" : "chuyển quyền cho học sinh khác"})
                  {t.note ? ` — ${t.note}` : ""}
                </span>
                <button type="button" className="text-xs text-[var(--accent-soft-ink)]" onClick={() => onEditTransfer(t)}>Sửa</button>
                <button type="button" className="text-xs text-[var(--danger)]" onClick={() => onDeleteTransfer(t)}>Xóa</button>
              </li>
            ))}
            {enr.transfersIn.map((t) => (
              <li key={`in-${t.id}`}>
                {fmtDate(t.date)} — nhận chuyển đến {formatVND(t.amount)} từ {t.fromStudentName || "học sinh khác"}
                {t.fromClassName ? ` · lớp ${t.fromClassName}` : ""} ({t.kind === "class" ? "chuyển lớp" : "chuyển quyền cho học sinh khác"})
                {t.note ? ` — ${t.note}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {enr.refunds.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Hoàn phí</h3>
          <ul className="space-y-1 text-sm">
            {enr.refunds.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-2">
                <span>
                  {fmtDate(r.date)} — hoàn {formatVND(r.amount)}
                  {r.note ? ` (${r.note})` : ""}
                </span>
                <button type="button" className="text-xs text-[var(--accent-soft-ink)]" onClick={() => onEditRefund(r)}>Sửa</button>
                <button type="button" className="text-xs text-[var(--danger)]" onClick={() => onDeleteRefund(r)}>Xóa</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Buổi học & điểm danh</h3>
        <div className="max-h-72 overflow-auto rounded-[16px] border border-[var(--border-subtle)]">
          <DataTable>
            <THead>
              <TR>
                <TH>Ngày</TH>
                <TH>Buổi</TH>
                <TH>Điểm danh</TH>
              </TR>
            </THead>
            <tbody>
              {enr.sessions.map((s) => (
                <TR key={s.date}>
                  <TD className="whitespace-nowrap">{fmtDate(s.date)}</TD>
                  <TD>
                    <span className="whitespace-nowrap">
                      {s.cancelledByHoliday ? "Lớp nghỉ (trung tâm)" : s.isMakeup ? "Học bù" : s.online ? "Buổi online" : "Buổi học"}
                    </span>
                    <span className="block whitespace-nowrap text-xs text-[var(--ink-muted)]">{s.startTime}–{s.endTime}</span>
                  </TD>
                  <TD>
                    {s.cancelledByHoliday ? (
                      <span className="text-xs text-[var(--ink-muted)]">—</span>
                    ) : (
                      <Select
                        value={s.attendance ?? ""}
                        options={ATT_OPTIONS}
                        onChange={(v) => onMark(s.date, String(v))}
                        ariaLabel={`Điểm danh ngày ${fmtDate(s.date)}`}
                        className="w-44"
                      />
                    )}
                  </TD>
                </TR>
              ))}
            </tbody>
          </DataTable>
          {enr.sessions.length === 0 && <p className="p-3 text-sm text-[var(--ink-muted)]">Chưa có buổi học nào trong sổ đến tháng này.</p>}
        </div>
      </div>
    </section>
  );
}

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="soft-panel my-8 w-full max-w-lg rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="mb-4 text-[18px] font-semibold text-[var(--ink-primary)]">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function PaymentModal({ enrollment, payment, onClose, onSaved }: { enrollment: Enrollment; payment?: PaymentRow; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(payment?.date ?? todayStr());
  const [amount, setAmount] = useState(payment?.amount ?? 0);
  const [method, setMethod] = useState(payment?.method ?? "Chuyển khoản");
  const [note, setNote] = useState(payment?.note ?? "");
  const [invoiceIssued, setInvoiceIssued] = useState(payment?.invoiceIssued ?? false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setError("");
    if (!(amount > 0)) { setError("Số tiền phải lớn hơn 0."); return; }
    setSaving(true);
    try {
      const body = { amount, date, method, note, invoiceIssued };
      if (payment) {
        await apiFetch(`/api/payments/${payment.id}`, { method: "PUT", body: JSON.stringify(body) });
      } else {
        await apiFetch("/api/payments", { method: "POST", body: JSON.stringify({ enrollmentId: enrollment.id, ...body }) });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được khoản đóng");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={payment ? "Sửa khoản đóng" : `Đóng tiền — ${enrollment.className}`} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label className="label">Ngày đóng</label>
          <VietnameseDatePicker value={date} onChange={setDate} ariaLabel="Ngày đóng" className="w-full" />
        </div>
        <div>
          <label className="label">Số tiền (đ)</label>
          <input className="input w-full" type="number" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Số tiền đóng" />
        </div>
        <div>
          <label className="label">Hình thức</label>
          <Select
            value={method}
            options={[...PAYMENT_METHODS].map((m) => ({ value: m, label: m }))}
            onChange={(v) => setMethod(String(v))}
            ariaLabel="Hình thức đóng"
            className="w-full"
          />
        </div>
        <div>
          <label className="label">Ghi chú</label>
          <input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú khoản đóng" />
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--ink-primary)]">
          <input type="checkbox" checked={invoiceIssued} onChange={(e) => setInvoiceIssued(e.target.checked)} />
          Đã xuất hóa đơn
        </label>
        <p className="text-xs text-[var(--ink-muted)]">
          Tiền tự phân bổ vào tháng nợ cũ nhất (FIFO), phần thừa chuyển tháng sau.
        </p>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu khoản đóng"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function TransferModal({ enrollment, transfer, classes, onClose, onSaved }: { enrollment: Enrollment; transfer?: TransferOut; classes: ClassOption[]; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<"class" | "student">(transfer?.kind === "student" ? "student" : "class");
  const [targetClassId, setTargetClassId] = useState(transfer?.toClassId || 0);
  const [targetStudentSearch, setTargetStudentSearch] = useState("");
  const [targetStudentId, setTargetStudentId] = useState(transfer?.toStudentId || 0);
  const [targetStudentName, setTargetStudentName] = useState(transfer?.toStudentName || "");
  const [targetEnrollmentId, setTargetEnrollmentId] = useState(transfer?.toEnrollmentId || 0);
  const [amount, setAmount] = useState(transfer?.amount ?? Math.max(0, enrollment.balance));
  const [date, setDate] = useState(transfer?.date ?? todayStr());
  const [note, setNote] = useState(transfer?.note ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const maxAmount = enrollment.totalPaid - enrollment.totalRefunded + (transfer?.amount ?? 0);

  const studentSearchQ = useQuery({
    queryKey: ["transfer-student-search", targetStudentSearch],
    queryFn: () => apiFetch<{ id: number; name: string; code: string }[]>(`/api/students?q=${encodeURIComponent(targetStudentSearch)}`),
    enabled: kind === "student" && targetStudentSearch.trim().length >= 2,
  });
  const targetDetailQ = useQuery({
    queryKey: ["transfer-target-detail", targetStudentId],
    queryFn: () => apiFetch<{ enrollments: { id: number; className: string }[] }>(`/api/students/${targetStudentId}`),
    enabled: kind === "student" && targetStudentId > 0,
  });

  async function save() {
    setError("");
    if (!(amount > 0)) { setError("Số tiền phải lớn hơn 0."); return; }
    if (amount > maxAmount) { setError(`Số tiền chuyển tối đa ${formatVND(maxAmount)}.`); return; }
    if (kind === "class" && !targetClassId) { setError("Chọn lớp nhận."); return; }
    if (kind === "student" && !targetStudentId && !targetEnrollmentId) { setError("Chọn học sinh nhận."); return; }
    setSaving(true);
    try {
      if (transfer) {
        await apiFetch(`/api/transfers/${transfer.id}`, {
          method: "PUT",
          body: JSON.stringify({ amount, date, note, targetEnrollmentId: targetEnrollmentId || null, targetClassId: targetClassId || null, targetStudentId: targetStudentId || null }),
        });
      } else {
        await apiFetch("/api/transfers", {
          method: "POST",
          body: JSON.stringify({
            sourceEnrollmentId: enrollment.id, amount, date, note, targetType: kind,
            targetClassId: kind === "class" ? targetClassId : targetClassId || undefined,
            targetStudentId: kind === "student" ? targetStudentId || undefined : undefined,
            targetEnrollmentId: kind === "student" && targetEnrollmentId ? targetEnrollmentId : undefined,
          }),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được khoản chuyển");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={transfer ? "Sửa khoản chuyển học phí" : `Chuyển học phí — ${enrollment.className}`} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-1">
            <input type="radio" name="transfer-kind" checked={kind === "class"} onChange={() => setKind("class")} />
            Chuyển sang lớp khác
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="transfer-kind" checked={kind === "student"} onChange={() => setKind("student")} />
            Chuyển quyền cho học sinh khác
          </label>
        </div>
        {kind === "class" ? (
          <div>
            <label className="label">Lớp nhận</label>
            <Select
              value={targetClassId}
              options={[
                { value: 0, label: "— Chọn lớp nhận —" },
                ...classes.filter((c) => transfer || c.id !== enrollment.classId).map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(v) => setTargetClassId(Number(v))}
              ariaLabel="Lớp nhận"
              className="w-full"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="label">Học sinh nhận (tìm theo tên/mã)</label>
              <input
                className="input w-full"
                value={targetStudentId > 0 ? targetStudentName : targetStudentSearch}
                placeholder="Gõ ít nhất 2 ký tự để tìm…"
                onChange={(e) => {
                  setTargetStudentSearch(e.target.value);
                  setTargetStudentId(0);
                  setTargetStudentName("");
                  setTargetEnrollmentId(0);
                }}
                aria-label="Tìm học sinh nhận"
              />
              {studentSearchQ.data && studentSearchQ.data.length > 0 && targetStudentId === 0 && (
                <ul className="mt-1 divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-subtle)]">
                  {studentSearchQ.data.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm"
                        onClick={() => {
                          setTargetStudentId(s.id);
                          setTargetStudentName(s.name);
                          setTargetStudentSearch("");
                        }}
                      >
                        {s.name} ({s.code})
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {targetDetailQ.data && targetDetailQ.data.enrollments.length > 0 && (
              <div>
                <label className="label">Lớp của học sinh nhận</label>
                <Select
                  value={targetEnrollmentId}
                  options={[
                    { value: 0, label: "— Ghi danh mới (chọn lớp bên dưới) —" },
                    ...targetDetailQ.data.enrollments.map((e) => ({ value: e.id, label: e.className })),
                  ]}
                  onChange={(v) => setTargetEnrollmentId(Number(v))}
                  ariaLabel="Ghi danh nhận"
                  className="w-full"
                />
              </div>
            )}
            {targetStudentId > 0 && targetEnrollmentId === 0 && (
              <div>
                <label className="label">Lớp nhận (tạo ghi danh mới)</label>
                <Select
                  value={targetClassId}
                  options={[{ value: 0, label: "— Chọn lớp nhận —" }, ...classes.map((c) => ({ value: c.id, label: c.name }))]}
                  onChange={(v) => setTargetClassId(Number(v))}
                  ariaLabel="Lớp nhận cho ghi danh mới"
                  className="w-full"
                />
              </div>
            )}
          </>
        )}
        <div>
          <label className="label">Số tiền (đ) — tối đa {formatVND(maxAmount)}</label>
          <input className="input w-full" type="number" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Số tiền chuyển" />
        </div>
        <div>
          <label className="label">Ngày chuyển</label>
          <VietnameseDatePicker value={date} onChange={setDate} ariaLabel="Ngày chuyển" className="w-full" />
        </div>
        <div>
          <label className="label">Ghi chú</label>
          <input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú khoản chuyển" />
        </div>
        <p className="text-xs text-[var(--ink-muted)]">
          Chuyển đi giảm tổng đã đóng và tăng còn nợ của nguồn, bên nhận tăng tổng đã đóng. Chỉ chuyển một lần, sau đó
          khóa chuyển tiếp, bảo lưu và hoàn phí.
        </p>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu khoản chuyển"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function RefundModal({ enrollment, refund, onClose, onSaved }: { enrollment: Enrollment; refund?: RefundRow; onClose: () => void; onSaved: () => void }) {
  const [month, setMonth] = useState<string>(monthStr(nowMonth()));
  const [amount, setAmount] = useState(refund?.amount ?? 0);
  const [date, setDate] = useState(refund?.date ?? todayStr());
  const [note, setNote] = useState(refund?.note ?? "");
  const [suggest, setSuggest] = useState<null | { amount: number; sessionsUsed: number; reason: string }>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function suggestRefund() {
    setError("");
    try {
      const r = await apiFetch<{ amount: number; sessionsUsed: number; reason: string }>(
        `/api/refunds/suggest?enrollmentId=${enrollment.id}&month=${month}`,
      );
      setSuggest(r);
      setAmount(r.amount);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gợi ý được mức hoàn");
    }
  }

  async function save() {
    setError("");
    if (!(amount > 0)) { setError("Số tiền hoàn phải lớn hơn 0."); return; }
    setSaving(true);
    try {
      if (refund) {
        // Sửa khoản hoàn: giữ nguyên tháng gốc (hệ gốc không hiển thị tháng ở khoản hoàn).
        await apiFetch(`/api/refunds/${refund.id}`, { method: "PUT", body: JSON.stringify({ amount, date, reason: note }) });
      } else {
        await apiFetch("/api/refunds", {
          method: "POST",
          body: JSON.stringify({ enrollmentId: enrollment.id, month, amount, date, reason: note, sessionsUsed: suggest?.sessionsUsed ?? 0 }),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được khoản hoàn");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={refund ? "Sửa khoản hoàn phí" : `Hoàn phí — ${enrollment.className}`} onClose={onClose}>
      <div className="space-y-3">
        {!refund && (
          <>
            <div>
              <label className="label">Tháng hoàn</label>
              <MonthPickerInput value={month} onChange={setMonth} ariaLabel="Tháng hoàn" placeholder="Chọn tháng" className="w-full" />
            </div>
            <button type="button" className="btn-secondary" onClick={suggestRefund}>
              Gợi ý theo chính sách
            </button>
          </>
        )}
        {suggest && (
          <p className="text-sm text-[var(--ink-muted)]">
            Gợi ý: {formatVND(suggest.amount)} ({suggest.sessionsUsed} buổi đã dùng — {suggest.reason})
          </p>
        )}
        <div>
          <label className="label">Số tiền hoàn (đ)</label>
          <input className="input w-full" type="number" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Số tiền hoàn" />
        </div>
        <div>
          <label className="label">Ngày hoàn</label>
          <VietnameseDatePicker value={date} onChange={setDate} ariaLabel="Ngày hoàn" className="w-full" />
        </div>
        <div>
          <label className="label">Ghi chú</label>
          <input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú khoản hoàn" />
        </div>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu khoản hoàn"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function DiscountModal({ enrollment, onClose, onSaved }: { enrollment: Enrollment; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState(0);
  const [fromMonth, setFromMonth] = useState("");
  const [toMonth, setToMonth] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setError("");
    if (!(value > 0)) { setError("Giá trị giảm phải lớn hơn 0."); return; }
    if (kind === "percent" && value > 100) { setError("Giảm theo % không vượt quá 100."); return; }
    setSaving(true);
    try {
      await apiFetch("/api/discounts", {
        method: "POST",
        body: JSON.stringify({
          enrollmentId: enrollment.id, kind, value, reason,
          startMonth: fromMonth || undefined,
          endMonth: toMonth || null,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được ưu đãi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={`Giảm giá — ${enrollment.className}`} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label className="label">Loại giảm</label>
          <Select
            value={kind}
            options={[
              { value: "percent", label: "Giảm theo %" },
              { value: "amount", label: "Giảm số tiền/tháng" },
            ]}
            onChange={(v) => setKind(v as "percent" | "amount")}
            ariaLabel="Loại giảm giá"
            className="w-full"
          />
        </div>
        <div>
          <label className="label">{kind === "percent" ? "Phần trăm giảm (%)" : "Số tiền giảm/tháng (đ)"}</label>
          <input className="input w-full" type="number" value={value || ""} onChange={(e) => setValue(Number(e.target.value))} aria-label="Giá trị giảm" />
        </div>
        <div>
          <label className="label">Từ tháng (để trống = từ khi bắt đầu học)</label>
          <MonthPickerInput value={fromMonth} onChange={setFromMonth} ariaLabel="Áp dụng từ tháng" placeholder="Chọn tháng" className="w-full" />
        </div>
        <div>
          <label className="label">Đến tháng (để trống = dài hạn)</label>
          <MonthPickerInput value={toMonth} onChange={setToMonth} ariaLabel="Áp dụng đến tháng" placeholder="Chọn tháng" className="w-full" />
        </div>
        <div>
          <label className="label">Lý do</label>
          <input className="input w-full" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Lý do giảm giá" />
        </div>
        {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu ưu đãi"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function EditStudentModal({ detail, classes, onClose, onSaved }: { detail: StudentDetail; classes: ClassOption[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(detail.name);
  const [code, setCode] = useState(detail.code);
  const [school, setSchool] = useState(detail.school);
  const [phone, setPhone] = useState(detail.phone);
  const [parentName, setParentName] = useState(detail.parentName);
  const [parentPhone, setParentPhone] = useState(detail.parentPhone);
  const [address, setAddress] = useState(detail.address);
  const [status, setStatus] = useState(detail.status);
  const [note, setNote] = useState(detail.note);
  const [enrollments, setEnrollments] = useState(
    detail.enrollments.map((e) => ({
      id: e.id, classId: e.classId, status: e.status,
      startDate: e.startDate ?? "", endDate: e.endDate ?? "", reservedFrom: e.reservedFrom ?? "", note: e.note,
    })),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setError("");
    if (!name.trim()) { setError("Nhập họ tên học sinh."); return; }
    setSaving(true);
    try {
      await apiFetch(`/api/students/${detail.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim(), code: code.trim(), school, phone, parentName, parentPhone, address, status, note }),
      });
      for (const e of enrollments) {
        await apiFetch(`/api/enrollments/${e.id}`, {
          method: "PUT",
          body: JSON.stringify({
            studentId: detail.id, classId: e.classId, status: e.status,
            startDate: e.startDate || null, endDate: e.endDate || null,
            reservedFrom: e.reservedFrom || null, note: e.note,
          }),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được thông tin học sinh");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="soft-panel my-8 w-full max-w-2xl rounded-[22px] p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Sửa thông tin học sinh">
        <h2 className="mb-4 text-[18px] font-semibold text-[var(--ink-primary)]">Sửa thông tin học sinh</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Họ và tên *</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Họ và tên" />
          </div>
          <div>
            <label className="label">Mã học sinh</label>
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Mã học sinh" />
          </div>
          <div>
            <label className="label">Trường</label>
            <input className="input" value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Trường" />
          </div>
          <div>
            <label className="label">SĐT học sinh</label>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="SĐT học sinh" />
          </div>
          <div>
            <label className="label">Họ tên phụ huynh</label>
            <input className="input" value={parentName} onChange={(e) => setParentName(e.target.value)} aria-label="Họ tên phụ huynh" />
          </div>
          <div>
            <label className="label">SĐT phụ huynh</label>
            <input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} aria-label="SĐT phụ huynh" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Địa chỉ</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} aria-label="Địa chỉ" />
          </div>
          <div>
            <label className="label">Tình trạng</label>
            <Select
              value={status}
              options={["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp", "Chưa học"].map((s) => ({ value: s, label: s }))}
              onChange={(v) => setStatus(String(v))}
              ariaLabel="Tình trạng học sinh"
            />
          </div>
          <div>
            <label className="label">Ghi chú</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú học sinh" />
          </div>
        </div>

        <h3 className="mb-2 mt-5 text-sm font-semibold text-[var(--ink-primary)]">Ghi danh</h3>
        {enrollments.map((e, i) => {
          const warn = e.status === "Đã nghỉ" && !e.endDate ? "Đã nghỉ mà chưa có ngày nghỉ: hệ thống vẫn tính học phí." : e.status === "Bảo lưu" && !e.reservedFrom ? "Bảo lưu mà chưa có ngày bảo lưu: hệ thống vẫn tính học phí." : "";
          return (
            <div key={e.id} className="mb-3 rounded-[16px] border border-[var(--border-subtle)] p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label">Lớp</label>
                  <Select
                    value={e.classId}
                    options={classes.map((c) => ({ value: c.id, label: c.name }))}
                    onChange={(v) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, classId: Number(v) } : x)))}
                    ariaLabel={`Lớp của ghi danh ${i + 1}`}
                  />
                </div>
                <div>
                  <label className="label">Tình trạng</label>
                  <Select
                    value={e.status}
                    options={["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp", "Chưa học"].map((s) => ({ value: s, label: s }))}
                    onChange={(v) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, status: String(v) } : x)))}
                    ariaLabel={`Tình trạng ghi danh ${i + 1}`}
                  />
                </div>
                <div>
                  <label className="label">Ngày bắt đầu học</label>
                  <VietnameseDatePicker value={e.startDate} onChange={(v) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, startDate: v } : x)))} ariaLabel={`Ngày bắt đầu ghi danh ${i + 1}`} className="w-full" />
                </div>
                <div>
                  <label className="label">Ngày nghỉ học</label>
                  <VietnameseDatePicker value={e.endDate} onChange={(v) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, endDate: v } : x)))} ariaLabel={`Ngày nghỉ ghi danh ${i + 1}`} className="w-full" />
                </div>
                <div>
                  <label className="label">Bảo lưu từ ngày</label>
                  <VietnameseDatePicker value={e.reservedFrom} onChange={(v) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, reservedFrom: v } : x)))} ariaLabel={`Ngày bảo lưu ghi danh ${i + 1}`} className="w-full" />
                </div>
                <div>
                  <label className="label">Ghi chú ghi danh</label>
                  <input className="input" value={e.note} onChange={(ev) => setEnrollments(enrollments.map((x, j) => (j === i ? { ...x, note: ev.target.value } : x)))} aria-label={`Ghi chú ghi danh ${i + 1}`} />
                </div>
              </div>
              {warn && <p className="mt-2 text-xs text-[var(--danger)]">⚠ {warn}</p>}
            </div>
          );
        })}
        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? "Đang lưu…" : "Lưu thông tin"}
          </button>
        </div>
      </div>
    </div>
  );
}
