"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { formatVND } from "@/components/ui/format";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import { TopBarActions } from "@/components/TopBarActions";
import {
  DataTable,
  PageHeader,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";
import { EmptyState, Modal, Select, apiFetch, toast } from "@/components/ui";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

export const dynamic = "force-dynamic";

/* Đối soát lớp liên kết — đúng hệ gốc (SettlementView + SettlementTable trong
   client/src/views/AttendanceSettlement.tsx và Staff.tsx).
   - Danh sách chọn: giáo viên liên kết (có phí QL), mọi giáo viên, và người
     được mở từ hồ sơ nhân sự — lương của ai cũng phải xem được ở đối soát
     của người đó.
   - Dòng "chỉ lương": lớp tự mở (trung tâm thu học phí, trả lương trực tiếp)
     hoặc lớp mà người này là giáo viên thứ hai — chỉ hiện lương, số âm.
   - Số dư tháng trước + đã nộp/hoàn trong tháng + tổng còn phải đóng/hoàn lại. */

interface StaffItem {
  id: number;
  name: string;
  role?: string;
  mgmtFeePercent?: number | null;
}

interface SettlementRow {
  classId: number;
  className: string;
  classType: string;
  salaryOnly: boolean;
  sessionsTotal: number;
  sessionsByTeacher: number;
  tuitionGross: number;
  mgmtFee: number;
  roomCost: number;
  teacherSalary: number;
  taSalary: number;
  amountDue: number;
}

interface TransferItem {
  id: number;
  date: string;
  amount: number;
  note: string;
}

interface SettlementData {
  staffId: number;
  teacherName: string;
  month: string;
  mgmtFeePercent: number | null;
  rows: SettlementRow[];
  totals: {
    tuitionGross: number;
    mgmtFee: number;
    roomCost: number;
    teacherSalary: number;
    taSalary: number;
    amountDue: number;
  };
  previousBalance: number;
  transferredThisMonth: number;
  finalDue: number;
  transfers: TransferItem[];
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseMonth(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}

function monthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function Box({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--surface-sheet)] px-3 py-2">
      <p className="text-xs text-[var(--ink-muted)]">{label}</p>
      <p className={`tnum text-base font-semibold ${highlight ? "text-[#B3402A]" : "text-[var(--ink-primary)]"}`}>
        {value}
      </p>
    </div>
  );
}

export default function SettlementPage() {
  const [month, setMonth] = useState(currentMonth());
  const [staffId, setStaffId] = useState<number | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);

  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<StaffItem[]>("/api/staff"),
    placeholderData: keepPreviousData,
  });
  const allStaff = staffQuery.data ?? [];
  // Danh sách chọn: giáo viên liên kết (có phí QL), mọi giáo viên.
  const teachers = allStaff.filter(
    (s) => s.mgmtFeePercent != null || s.role === "Giáo viên",
  );
  const effectiveId = staffId ?? teachers[0]?.id ?? null;

  const {
    data,
    isPending,
    error: queryError,
  } = useQuery({
    queryKey: ["settlement", effectiveId, month],
    queryFn: () =>
      apiFetch<SettlementData>(`/api/settlement?staffId=${effectiveId}&month=${month}`),
    enabled: effectiveId != null,
    placeholderData: keepPreviousData,
  });
  const shownError =
    (staffQuery.error instanceof Error ? staffQuery.error.message : "") ||
    (queryError instanceof Error ? queryError.message : "");

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
      </TopBarActions>
      <PageHeader title="Đối soát lớp liên kết" />

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64 min-w-0">
          <Select
            value={effectiveId ?? ""}
            placeholder="— Chọn giáo viên —"
            ariaLabel="Chọn giáo viên đối soát"
            options={teachers.map((t) => ({
              value: t.id,
              label: `${t.name}${t.mgmtFeePercent != null ? ` (phí QL ${t.mgmtFeePercent}%)` : ""}`,
            }))}
            onChange={(v) => setStaffId(v === "" ? null : Number(v))}
          />
        </div>
        {effectiveId != null && (
          <button type="button" className="btn-primary" onClick={() => setShowTransfer(true)}>
            Ghi nộp/hoàn tiền
          </button>
        )}
      </div>

      {shownError && (
        <p role="alert" className="text-[15px] text-[var(--danger)]">
          {shownError}
        </p>
      )}

      {data ? (
        <SettlementTable data={data} />
      ) : (
        <p className="text-[15px] text-[var(--ink-muted)]">
          {staffQuery.isPending || (effectiveId != null && isPending)
            ? "Đang tính đối soát…"
            : "Chưa có giáo viên lớp liên kết."}
        </p>
      )}

      {showTransfer && effectiveId != null && (
        <TransferFormModal staffId={effectiveId} onClose={() => setShowTransfer(false)} />
      )}
    </div>
  );
}

function SettlementTable({ data }: { data: SettlementData }) {
  const queryClient = useQueryClient();
  const deleteMut = useMutation({
    mutationFn: async (id: number) =>
      apiFetch(`/api/teacher-transfers/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settlement"] });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast("Đã xóa khoản chuyển");
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Không xóa được khoản chuyển", "error"),
  });

  return (
    <div className="space-y-3">
      {data.rows.length === 0 ? (
        <EmptyState title="Giáo viên này không có lớp nào cần đối soát trong tháng này." />
      ) : (
        <>
          <div className="soft-panel overflow-x-auto rounded-[22px]">
            <DataTable>
              <THead>
                <TR>
                  <TH>Lớp</TH>
                  <TH align="right">Buổi dạy</TH>
                  <TH align="right">Học phí</TH>
                  <TH align="right">
                    Phí QL{data.mgmtFeePercent != null ? ` (${data.mgmtFeePercent}%)` : ""}
                  </TH>
                  <TH align="right">Tiền phòng</TH>
                  <TH align="right">Lương GV</TH>
                  <TH align="right">Lương TG</TH>
                  <TH align="right">Cần đóng</TH>
                </TR>
              </THead>
              <tbody>
                {data.rows.map((r) => (
                  <TR key={r.classId}>
                    <TD>
                      <span className="font-medium whitespace-nowrap">{r.className}</span>
                      {r.salaryOnly && (
                        <span className="mt-0.5 block w-fit whitespace-nowrap rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs font-normal text-[var(--ink-muted)]">
                          {r.classType === "tu_mo" ? "Lớp tự mở — chỉ lương" : "Giáo viên thứ hai — chỉ lương"}
                        </span>
                      )}
                    </TD>
                    <TD align="right">
                      {r.sessionsByTeacher}/{r.sessionsTotal}
                    </TD>
                    <TD align="right">{r.salaryOnly ? "—" : formatVND(r.tuitionGross)}</TD>
                    <TD align="right">{r.salaryOnly ? "—" : `−${formatVND(r.mgmtFee)}`}</TD>
                    <TD align="right">{r.salaryOnly ? "—" : `−${formatVND(r.roomCost)}`}</TD>
                    <TD align="right">−{formatVND(r.teacherSalary)}</TD>
                    <TD align="right">{r.salaryOnly ? "—" : `−${formatVND(r.taSalary)}`}</TD>
                    <TD align="right">
                      <span className={`tnum font-medium ${r.amountDue < 0 ? "text-[var(--accent-soft-ink)]" : ""}`}>
                        {formatVND(r.amountDue)}
                      </span>
                    </TD>
                  </TR>
                ))}
                <TR className="bg-[var(--surface-subtle)] font-medium">
                  <TD>Tổng tháng</TD>
                  <TD align="right">{null}</TD>
                  <TD align="right">{formatVND(data.totals.tuitionGross)}</TD>
                  <TD align="right">−{formatVND(data.totals.mgmtFee)}</TD>
                  <TD align="right">−{formatVND(data.totals.roomCost)}</TD>
                  <TD align="right">−{formatVND(data.totals.teacherSalary)}</TD>
                  <TD align="right">−{formatVND(data.totals.taSalary)}</TD>
                  <TD align="right">{formatVND(data.totals.amountDue)}</TD>
                </TR>
              </tbody>
            </DataTable>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Box label="Dư nợ tháng trước chuyển sang" value={formatVND(data.previousBalance)} />
            <Box label="Cần đóng tháng này" value={formatVND(data.totals.amountDue)} />
            <Box label="Đã nộp/hoàn trong tháng" value={formatVND(data.transferredThisMonth)} />
            <Box
              label={data.finalDue >= 0 ? "Tổng còn phải đóng" : "Trung tâm hoàn lại"}
              value={formatVND(Math.abs(data.finalDue))}
              highlight={data.finalDue !== 0}
            />
          </div>
          <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            Tiền phòng đã gồm VAT theo cài đặt. Số âm ở cột “Cần đóng” nghĩa là trung tâm còn phải trả cho giáo viên
            (lương hoặc tiền hoàn); số dư chuyển sang tháng sau. Không áp dụng tạm ứng.
            {data.rows.some((r) => r.salaryOnly) &&
              " Dòng “chỉ lương”: lớp tự mở do trung tâm thu học phí và trả lương trực tiếp, hoặc lớp mà người này là giáo viên thứ hai — lương tính trong đối soát của chính giáo viên đó, không trừ vào đối soát của giáo viên phụ trách lớp liên kết."}
          </p>
        </>
      )}

      {data.transfers.length > 0 && (
        <div className="mt-3">
          <p className="text-[15px] font-medium text-[var(--ink-primary)]">Lịch sử nộp/hoàn</p>
          <ul className="mt-1 space-y-1">
            {data.transfers.map((t) => (
              <li key={t.id} className="flex flex-wrap items-baseline gap-2 text-[15px]">
                <span>
                  {fmtDate(t.date)} — {t.amount >= 0 ? "GV nộp" : "Hoàn GV"} <b>{formatVND(Math.abs(t.amount))}</b>
                  {t.note ? <span className="text-[var(--ink-muted)]"> ({t.note})</span> : null}
                </span>
                <button
                  type="button"
                  aria-label={`Xóa khoản chuyển ${t.id}`}
                  className="text-[#B3402A]"
                  disabled={deleteMut.isPending}
                  onClick={() => deleteMut.mutate(t.id)}
                >
                  Xóa
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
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
      void queryClient.invalidateQueries({ queryKey: ["settlement"] });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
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
