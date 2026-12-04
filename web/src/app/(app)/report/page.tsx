"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { formatVND, VND } from "@/components/ui/format";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import MonthPickerInput from "@/components/ui/MonthPickerInput";
import SoftKpiGrid from "@/components/ui/SoftKpiGrid";
import { TopBarActions } from "@/components/TopBarActions";
import {
  DataTable,
  PageHeader,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";
import { Modal, apiFetch } from "@/components/ui";

export const dynamic = "force-dynamic";

/* Báo cáo tháng — đúng hệ gốc (ReportView trong client/src/views/Report.tsx):
   10 chỉ tiêu, chi phí chung của tháng (nhập/xóa), bảng theo lớp.
   Số liệu tính theo học phí phải thu trong tháng. */

interface Expense {
  id: number;
  amount: number;
  note: string;
}

interface PerClassRow {
  classId: number;
  className: string;
  type: string;
  sessions: number;
  tuitionDue: number;
  collected: number;
}

interface ReportData {
  month: string;
  selfOpenedTuition?: number;
  mgmtFees?: number;
  roomFees?: number;
  grossRevenue?: number;
  selfOpenedTeacherCost?: number;
  selfOpenedTaCost?: number;
  selfOpenedRoomCost?: number;
  grossProfit?: number;
  commonCosts?: number;
  netProfit?: number;
  expenses?: Expense[];
  perClass?: PerClassRow[];
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function parseMonth(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}

function monthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}

export default function ReportPage() {
  const [month, setMonth] = useState(currentMonth());
  const [showExpense, setShowExpense] = useState(false);

  const queryClient = useQueryClient();
  const {
    data,
    isPending,
    isFetching,
    error: queryError,
  } = useQuery({
    queryKey: ["report", month],
    queryFn: () => apiFetch<ReportData>(`/api/report?month=${month}`),
    placeholderData: keepPreviousData,
  });
  const loading = isPending && !data;
  /* Đang tải tháng mới: keepPreviousData vẫn hiện số tháng cũ — hiện chỉ báo
     + làm mờ số liệu để người dùng biết số đang xem là số cũ. */
  const switching = isFetching && !!data;
  const monthLabel = `tháng ${parseMonth(month).month}, ${parseMonth(month).year}`;
  const shownError = queryError instanceof Error ? queryError.message : "";

  const deleteMut = useMutation({
    mutationFn: async (id: number) =>
      apiFetch(`/api/expenses/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["report", month] });
    },
  });

  const d = data;
  const commonCosts = d?.commonCosts ?? 0;
  const netProfit = d?.netProfit ?? 0;

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
        {switching && (
          <span
            role="status"
            className="hidden h-10 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--bg-surface)] px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] shadow-sm ring-1 ring-[var(--border-subtle)] md:flex"
          >
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--accent-soft-ink)]" aria-hidden />
            Đang tải dữ liệu {monthLabel}…
          </span>
        )}
        <button
          type="button"
          onClick={() => setShowExpense(true)}
          className="glass-bubble flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
        >
          Nhập chi phí chung
        </button>
      </TopBarActions>
      <PageHeader title="Báo cáo tháng" />

      {shownError && (
        <p role="alert" className="text-[13.5px] text-[var(--danger)]">
          {shownError}
        </p>
      )}

      {loading && <p className="text-[15px] text-[var(--ink-muted)]">Đang tính báo cáo…</p>}

      {!loading && d && (
        <div className={switching ? "space-y-6 opacity-60 transition-opacity duration-200" : "space-y-6"}>
          <SoftKpiGrid
            items={[
              { label: "Học phí lớp tự mở", value: <VND value={d.selfOpenedTuition} /> },
              { label: "Phí quản lý lớp liên kết", value: <VND value={d.mgmtFees} /> },
              { label: "Tiền phòng thu từ lớp liên kết", value: <VND value={d.roomFees} /> },
              { label: "Doanh thu gộp", value: <VND value={d.grossRevenue} /> },
              {
                label: "Lương GV lớp tự mở",
                value: (
                  <span className="tnum whitespace-nowrap">−<VND value={d.selfOpenedTeacherCost} /></span>
                ),
              },
              {
                label: "Lương TG lớp tự mở",
                value: (
                  <span className="tnum whitespace-nowrap">−<VND value={d.selfOpenedTaCost} /></span>
                ),
              },
              {
                label: "Tiền phòng lớp tự mở",
                value: (
                  <span className="tnum whitespace-nowrap">−<VND value={d.selfOpenedRoomCost} /></span>
                ),
              },
              { label: "Lợi nhuận gộp", value: <VND value={d.grossProfit} /> },
              {
                label: "Chi phí chung",
                value: (
                  <span className={`tnum whitespace-nowrap ${commonCosts > 0 ? "text-[var(--danger)]" : ""}`}>
                    −<VND value={commonCosts} />
                  </span>
                ),
              },
              {
                label: "Lợi nhuận ròng",
                value: (
                  <span className={`tnum whitespace-nowrap ${netProfit < 0 ? "text-[var(--danger)]" : ""}`}>
                    <VND value={netProfit} />
                  </span>
                ),
              },
            ]}
          />

          <section>
            <h2 className="mb-3 text-[18px] font-semibold text-[var(--ink-primary)]">Chi phí chung của tháng</h2>
            {(d.expenses ?? []).length === 0 ? (
              <p className="text-[15px] text-[var(--ink-muted)]">Chưa nhập chi phí chung cho tháng này.</p>
            ) : (
              <ul className="max-w-2xl space-y-1">
                {(d.expenses ?? []).map((e) => (
                  <li key={e.id} className="flex items-baseline gap-2 text-[15px]">
                    <span>
                      {e.note || "Chi phí chung"} — <b>{formatVND(e.amount)}</b>
                    </span>
                    <button
                      type="button"
                      aria-label={`Xóa chi phí ${e.id}`}
                      className="text-[#B3402A]"
                      disabled={deleteMut.isPending}
                      onClick={() => deleteMut.mutate(e.id)}
                    >
                      Xóa
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-[18px] font-semibold text-[var(--ink-primary)]">Theo lớp</h2>
            <DataTable>
              <THead>
                <TR>
                  <TH>Lớp</TH>
                  <TH>Loại hình</TH>
                  <TH align="right">Buổi</TH>
                  <TH align="right">Học phí phải thu</TH>
                  <TH align="right">Đã thu trong tháng</TH>
                </TR>
              </THead>
              <tbody>
                {(d.perClass ?? []).map((c) => (
                  <TR key={c.classId}>
                    <TD className="font-medium whitespace-nowrap">{c.className}</TD>
                    <TD className="whitespace-nowrap">{c.type === "tu_mo" ? "Tự mở" : "Liên kết"}</TD>
                    <TD align="right">{c.sessions}</TD>
                    <TD align="right">{formatVND(c.tuitionDue)}</TD>
                    <TD align="right">{formatVND(c.collected)}</TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
          </section>
        </div>
      )}

      {showExpense && <ExpenseModal month={month} onClose={() => setShowExpense(false)} />}
    </div>
  );
}

function ExpenseModal({ month, onClose }: { month: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [m, setM] = useState(month);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (amount <= 0) return;
    setSaving(true);
    try {
      // Chi phí chung hệ gốc chỉ có nội dung (note); cột name của DB mới là
      // bắt buộc nên ghi cùng nội dung vào cả hai.
      await apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({ month: m, name: note, amount, note }),
      });
      void queryClient.invalidateQueries({ queryKey: ["report"] });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Nhập chi phí chung">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="label" htmlFor="exp-month">Tháng</label>
          <MonthPickerInput
            id="exp-month"
            ariaLabel="Tháng chi phí chung"
            value={m}
            onChange={setM}
            placeholder="Chọn tháng"
            className="w-full"
          />
        </div>
        <div>
          <label className="label" htmlFor="exp-amount">Số tiền (đ)</label>
          <input
            id="exp-amount"
            aria-label="Số tiền chi phí chung"
            type="number"
            min={0}
            className="input"
            value={amount || ""}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="exp-note">Nội dung</label>
          <input
            id="exp-note"
            aria-label="Nội dung chi phí chung"
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>Hủy</button>
        <button type="button" className="btn-primary" disabled={amount <= 0 || saving} onClick={save}>
          {saving ? "Đang lưu..." : "Lưu chi phí"}
        </button>
      </div>
    </Modal>
  );
}
