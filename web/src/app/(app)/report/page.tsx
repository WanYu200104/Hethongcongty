"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { formatVND, VND } from "@/components/ui/format";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import SoftKpiGrid from "@/components/ui/SoftKpiGrid";
import SoftKpiSkeleton from "@/components/ui/SoftKpiSkeleton";
import { TopBarActions } from "@/components/TopBarActions";
import {
  DataTable,
  PageHeader,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";
import { EmptyState, Menu as RowMenu, apiFetch } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Expense {
  id: number;
  name: string;
  amount: number;
  note?: string;
  month?: string;
}

interface SelfOpenedSummary {
  tuition?: number;
  teacherCost?: number;
  roomCost?: number;
}

interface LinkedSummary {
  tuition?: number;
  mgmtFee?: number;
}

interface ReportData {
  month: string;
  grossRevenue?: number;
  grossProfit?: number;
  commonCosts?: number;
  netProfit?: number;
  selfOpened?: SelfOpenedSummary;
  linked?: LinkedSummary;
  byTeacher?: Record<string, unknown>[];
  byClass?: Record<string, unknown>[];
  expenses?: Expense[];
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

function cellVal(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null) return String(v);
  }
  return "—";
}

function numVal(row: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const v = row[k];
    if (typeof v === "number") return v;
  }
  return undefined;
}

function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

interface LedgerRow {
  label: string;
  value: number;
  /** Width % of the proportion bar under this row (0–100). Omit for no bar. */
  barPct?: number;
}

function LedgerCard({
  title,
  badge,
  rows,
  footerLabel,
  footerValue,
}: {
  title: string;
  badge: string;
  rows: LedgerRow[];
  footerLabel: string;
  footerValue: number;
}) {
  return (
    <section className="soft-panel rounded-[22px] p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">{title}</h2>
        <span className="tnum shrink-0 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[13px] font-medium text-[var(--ink-secondary)]">
          {badge}
        </span>
      </div>
      <div className="mt-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="border-b border-[var(--border-subtle)] py-3.5 last:border-b-0"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] text-[var(--ink-secondary)]">{row.label}</span>
              <span className="tnum whitespace-nowrap text-[15px] font-medium text-[var(--ink-primary)]">
                {formatVND(row.value)}
              </span>
            </div>
            {row.barPct !== undefined && (
              <div
                aria-hidden="true"
                className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]"
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, row.barPct))}%`,
                    background: "var(--accent-gradient)",
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-[var(--border-default)] pt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
        <span>{footerLabel}</span>
        <span className="tnum">{formatVND(footerValue)}</span>
      </div>
    </section>
  );
}

type ExpensePayload = { id: number | null; name: string; amount: number; note?: string };

export default function ReportPage() {
  const [month, setMonth] = useState(currentMonth());
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [basisOpen, setBasisOpen] = useState(false);

  // Form chi phí
  const [expName, setExpName] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expNote, setExpNote] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);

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
  const shownError = error || (queryError instanceof Error ? queryError.message : "");

  /* Lưu chi phí — cập nhật lạc quan (0ms), hoàn lại nếu lưu lỗi. */
  const saveExpenseMutation = useMutation({
    mutationFn: (payload: ExpensePayload) => {
      const url = payload.id ? `/api/expenses/${payload.id}` : "/api/expenses";
      return apiFetch<Expense>(url, {
        method: payload.id ? "PUT" : "POST",
        body: JSON.stringify({
          month,
          name: payload.name,
          amount: payload.amount,
          note: payload.note,
        }),
      });
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["report", month] });
      const prev = queryClient.getQueryData<ReportData>(["report", month]);
      queryClient.setQueryData<ReportData>(["report", month], (old) => {
        if (!old) return old;
        const expenses = old.expenses ?? [];
        let next: Expense[];
        let delta: number;
        if (payload.id) {
          const oldExp = expenses.find((e) => e.id === payload.id);
          delta = payload.amount - (oldExp?.amount ?? 0);
          next = expenses.map((e) =>
            e.id === payload.id
              ? { ...e, name: payload.name, amount: payload.amount, note: payload.note }
              : e,
          );
        } else {
          delta = payload.amount;
          next = [
            ...expenses,
            { id: -Date.now(), name: payload.name, amount: payload.amount, note: payload.note, month },
          ];
        }
        return { ...old, expenses: next, commonCosts: (old.commonCosts ?? 0) + delta };
      });
      return { prev };
    },
    onError: (e, _payload, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["report", month], ctx.prev);
      setError(e instanceof Error ? e.message : "Không lưu được chi phí");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["report", month] });
    },
  });

  /* Xóa chi phí — cập nhật lạc quan (0ms), hoàn lại nếu xóa lỗi. */
  const deleteExpenseMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/expenses/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["report", month] });
      const prev = queryClient.getQueryData<ReportData>(["report", month]);
      queryClient.setQueryData<ReportData>(["report", month], (old) => {
        if (!old) return old;
        const removed = (old.expenses ?? []).find((e) => e.id === id);
        return {
          ...old,
          expenses: (old.expenses ?? []).filter((e) => e.id !== id),
          commonCosts: (old.commonCosts ?? 0) - (removed?.amount ?? 0),
        };
      });
      return { prev };
    },
    onError: (e, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(["report", month], ctx.prev);
      setError(e instanceof Error ? e.message : "Không xóa được chi phí");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["report", month] });
    },
  });

  const busy = saveExpenseMutation.isPending || deleteExpenseMutation.isPending;

  function saveExpense() {
    const amount = Number(expAmount);
    if (!expName.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Nhập tên chi phí và số tiền hợp lệ (≥ 0).");
      return;
    }
    setError("");
    setMsg("");
    const payload: ExpensePayload = {
      id: editingId,
      name: expName.trim(),
      amount,
      note: expNote.trim() || undefined,
    };
    const wasEditing = editingId !== null;
    saveExpenseMutation.mutate(payload, {
      onSuccess: () => {
        setMsg(wasEditing ? "Đã cập nhật chi phí." : "Đã thêm chi phí.");
        setExpName("");
        setExpAmount("");
        setExpNote("");
        setEditingId(null);
      },
    });
  }

  function startEdit(e: Expense) {
    setEditingId(e.id);
    setExpName(e.name);
    setExpAmount(String(e.amount));
    setExpNote(e.note ?? "");
    setError("");
    setMsg("");
  }

  function deleteExpense(id: number) {
    if (!confirm("Xóa chi phí này?")) return;
    setError("");
    deleteExpenseMutation.mutate(id, {
      onSuccess: () => setMsg("Đã xóa chi phí."),
    });
  }

  function exportCsv() {
    if (!data) return;
    const lines: (string | number)[][] = [];
    lines.push(["Báo cáo tháng", data.month]);
    lines.push([]);
    lines.push(["Chỉ tiêu", "Số tiền (VND)"]);
    lines.push(["Doanh thu (học phí phải thu)", data.grossRevenue ?? 0]);
    lines.push(["Lợi nhuận gộp", data.grossProfit ?? 0]);
    lines.push(["Chi phí chung", data.commonCosts ?? 0]);
    lines.push(["Lợi nhuận thuần", data.netProfit ?? 0]);
    lines.push([]);
    lines.push(["Chi phí chung chi tiết"]);
    lines.push(["Tên chi phí", "Số tiền (VND)", "Ghi chú"]);
    for (const e of data.expenses ?? []) {
      lines.push([e.name, e.amount, e.note ?? ""]);
    }
    lines.push([]);
    lines.push(["Theo giáo viên"]);
    lines.push(["Giáo viên", "Học phí phải thu", "Phí quản lý", "Lương"]);
    for (const r of data.byTeacher ?? []) {
      lines.push([
        cellVal(r, ["staffName", "teacherName", "name"]),
        numVal(r, ["tuitionDue", "tuitionGross", "tuition"]) ?? 0,
        numVal(r, ["mgmtFee"]) ?? 0,
        numVal(r, ["teacherSalary", "salary"]) ?? 0,
      ]);
    }
    lines.push([]);
    lines.push(["Theo lớp"]);
    lines.push(["Lớp", "Học phí phải thu", "Số buổi"]);
    for (const r of data.byClass ?? []) {
      lines.push([
        cellVal(r, ["className", "name"]),
        numVal(r, ["tuitionDue", "tuitionGross"]) ?? 0,
        numVal(r, ["sessions", "count"]) ?? 0,
      ]);
    }
    const csv = "\uFEFF" + lines.map((row) => row.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bao-cao-thang-${data.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const expenses = data?.expenses ?? [];
  const byTeacher = data?.byTeacher ?? [];
  const byClass = data?.byClass ?? [];

  const grossRevenue = data?.grossRevenue ?? 0;
  const grossMargin =
    grossRevenue > 0
      ? ((data?.grossProfit ?? 0) / grossRevenue) * 100
      : null;
  const netMargin =
    grossRevenue > 0
      ? ((data?.netProfit ?? 0) / grossRevenue) * 100
      : null;
  const pct = (v: number | null) =>
    v === null ? "—" : `${v.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

  const kpiItems = [
    {
      label: "Doanh thu phải thu",
      value: <VND value={data?.grossRevenue} />,
      sub: "Học phí phải thu trong tháng.",
    },
    {
      label: "Lợi nhuận gộp",
      value: <VND value={data?.grossProfit} />,
      sub: grossMargin === null ? "—" : `Biên lợi nhuận gộp: ${pct(grossMargin)}`,
    },
    {
      label: "Chi phí chung",
      value: <VND value={data?.commonCosts} />,
      sub: `${expenses.length} khoản chi phí trong tháng`,
    },
    {
      label: "Lợi nhuận thuần",
      value: <VND value={data?.netProfit} />,
      sub: netMargin === null ? "—" : `Biên lợi nhuận thuần: ${pct(netMargin)}`,
    },
  ];

  const selfTuition = data?.selfOpened?.tuition ?? 0;
  const selfTeacherCost = data?.selfOpened?.teacherCost ?? 0;
  const selfRoomCost = data?.selfOpened?.roomCost ?? 0;
  const selfProfit = selfTuition - selfTeacherCost - selfRoomCost;
  const linkedTuition = data?.linked?.tuition ?? 0;
  const linkedMgmtFee = data?.linked?.mgmtFee ?? 0;

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
        {switching && (
          <span
            role="status"
            className="hidden h-10 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--surface)] px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] shadow-sm ring-1 ring-[var(--border-subtle)] md:flex"
          >
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" aria-hidden />
            Đang tải dữ liệu {monthLabel}…
          </span>
        )}
        <button
          type="button"
          disabled={!data}
          onClick={exportCsv}
          className="glass-bubble flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50"
        >
          Xuất CSV
        </button>
      </TopBarActions>
      <PageHeader title="Báo cáo" />

      {/* Cơ sở tính — banner thu gọn, mặc định đóng */}
      <div className="glass-bubble rounded-[16px] px-4 py-2.5 text-[13.5px] leading-[1.45] text-[var(--ink-secondary)]">
        <div className="flex items-start justify-between gap-3">
          <p>
            Số liệu tính theo học phí phải thu trong tháng (khác báo cáo Word theo thực thu).
          </p>
          <button
            type="button"
            aria-expanded={basisOpen}
            onClick={() => setBasisOpen((v) => !v)}
            className="shrink-0 rounded font-medium text-[var(--accent)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            {basisOpen ? "Thu gọn" : "Chi tiết"}
          </button>
        </div>
        {basisOpen && (
          <p className="mt-3 border-t border-[var(--border-subtle)] pt-3">
            Báo cáo trên web này tính theo <strong>HỌC PHÍ PHẢI THU</strong> (tổng học
            phí các lớp phải đóng trong tháng, kể cả phần chưa thu). Báo cáo Word tháng
            đã chốt tính theo <strong>tiền đã thu thật</strong> — vì vậy hai báo cáo
            cùng một tháng sẽ cho con số khác nhau, đó là khác biệt về cơ sở tính chứ
            không phải sai sót. Chi phí chung phải nhập đúng tháng — kiểm tra lại trước
            khi chốt số.
          </p>
        )}
      </div>

      {shownError && (
        <p role="alert" className="text-[13.5px] text-[var(--danger)]">
          {shownError}
        </p>
      )}
      {msg && <p className="text-[13.5px] text-[var(--ink-secondary)]">{msg}</p>}

      {loading && <SoftKpiSkeleton />}

      {!loading && data && (
        <div className={switching ? "space-y-6 opacity-60 transition-opacity duration-200" : "space-y-6"}>
          <SoftKpiGrid items={kpiItems} />

          {(data.selfOpened || data.linked) && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {data.selfOpened && (
                <LedgerCard
                  title="Lớp tự mở"
                  badge={formatVND(selfProfit)}
                  rows={[
                    { label: "Học phí ghi nhận", value: selfTuition },
                    {
                      label: "Chi phí giảng dạy (GV & Trợ giảng)",
                      value: selfTeacherCost,
                      barPct: selfTuition > 0 ? (selfTeacherCost / selfTuition) * 100 : 0,
                    },
                    {
                      label: "Chi phí thuê & vận hành phòng",
                      value: selfRoomCost,
                      barPct: selfTuition > 0 ? (selfRoomCost / selfTuition) * 100 : 0,
                    },
                  ]}
                  footerLabel="Lợi nhuận mảng"
                  footerValue={selfProfit}
                />
              )}
              {data.linked && (
                <LedgerCard
                  title="Lớp liên kết"
                  badge={formatVND(linkedMgmtFee)}
                  rows={[
                    { label: "Học phí ghi nhận", value: linkedTuition },
                    {
                      label: "Phí quản lý lớp liên kết",
                      value: linkedMgmtFee,
                      barPct: linkedTuition > 0 ? (linkedMgmtFee / linkedTuition) * 100 : 0,
                    },
                  ]}
                  footerLabel="Phí quản lý giữ lại"
                  footerValue={linkedMgmtFee}
                />
              )}
            </div>
          )}

          {/* Chi phí chung */}
          <section className="soft-panel rounded-[22px] p-6">
            <h2 className="mb-4 text-[18px] font-semibold text-[var(--ink-primary)]">
              Chi phí chung tháng {parseMonth(month).month}/{parseMonth(month).year}
            </h2>
            <div className="mb-4 grid gap-3 md:grid-cols-[2fr_1fr_2fr_auto]">
              <div>
                <label className="label" htmlFor="exp-name">Tên chi phí</label>
                <input id="exp-name" className="input" value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="VD: Chi nước uống" />
              </div>
              <div>
                <label className="label" htmlFor="exp-amount">Số tiền (đ)</label>
                <input id="exp-amount" type="number" min={0} className="input" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="0" />
              </div>
              <div>
                <label className="label" htmlFor="exp-note">Ghi chú</label>
                <input id="exp-note" className="input" value={expNote} onChange={(e) => setExpNote(e.target.value)} />
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  className="glossy-espresso flex h-10 items-center rounded-full px-5 text-[14px] font-medium text-white transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50"
                  disabled={busy}
                  onClick={saveExpense}
                >
                  {editingId ? "Cập nhật" : "Thêm"}
                </button>
                {editingId && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setEditingId(null);
                      setExpName("");
                      setExpAmount("");
                      setExpNote("");
                    }}
                  >
                    Hủy
                  </button>
                )}
              </div>
            </div>
            {expenses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-default)]">
                <EmptyState
                  title="Chưa nhập chi phí chung nào cho tháng này"
                  hint="Lợi nhuận thuần đang bằng lợi nhuận gộp. Nhập đủ chi phí của đúng tháng trước khi chốt."
                />
              </div>
            ) : (
              <DataTable>
                <THead>
                  <TR>
                    <TH>Tên chi phí</TH>
                    <TH align="right">Số tiền</TH>
                    <TH>Ghi chú</TH>
                    <TH align="right">Thao tác</TH>
                  </TR>
                </THead>
                <tbody>
                  {expenses.map((e) => (
                    <TR key={e.id}>
                      <TD className="font-medium">{e.name}</TD>
                      <TD align="right">{formatVND(e.amount)}</TD>
                      <TD>{e.note ?? ""}</TD>
                      <TD align="right">
                        <div className="flex justify-end opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          <RowMenu
                            ariaLabel="Thao tác chi phí"
                            items={[
                              { label: "Sửa", onClick: () => startEdit(e) },
                              { label: "Xóa", danger: true, onClick: () => deleteExpense(e.id) },
                            ]}
                          >
                            •••
                          </RowMenu>
                        </div>
                      </TD>
                    </TR>
                  ))}
                  <TR className="font-semibold">
                    <TD>Tổng chi phí chung</TD>
                    <TD align="right">{formatVND(data.commonCosts)}</TD>
                    <TD>{null}</TD>
                    <TD>{null}</TD>
                  </TR>
                </tbody>
              </DataTable>
            )}
          </section>

          {/* Chi tiết theo giáo viên */}
          <section>
            <h2 className="mb-3 text-[18px] font-semibold text-[var(--ink-primary)]">Chi tiết theo giáo viên</h2>
            {byTeacher.length === 0 ? (
              <EmptyState title="Chưa có dữ liệu." />
            ) : (
              <DataTable>
                <THead>
                  <TR>
                    <TH>Giáo viên</TH>
                    <TH align="right">Học phí phải thu</TH>
                    <TH align="right">Phí quản lý</TH>
                    <TH align="right">Lương GV</TH>
                  </TR>
                </THead>
                <tbody>
                  {byTeacher.map((r, i) => (
                    <TR key={i}>
                      <TD className="font-medium">{cellVal(r, ["staffName", "teacherName", "name"])}</TD>
                      <TD align="right">{formatVND(numVal(r, ["tuitionDue", "tuitionGross", "tuition"]))}</TD>
                      <TD align="right">{formatVND(numVal(r, ["mgmtFee"]))}</TD>
                      <TD align="right">{formatVND(numVal(r, ["teacherSalary", "salary"]))}</TD>
                    </TR>
                  ))}
                </tbody>
              </DataTable>
            )}
          </section>

          {/* Chi tiết theo lớp */}
          <section>
            <h2 className="mb-3 text-[18px] font-semibold text-[var(--ink-primary)]">Chi tiết theo lớp</h2>
            {byClass.length === 0 ? (
              <EmptyState title="Chưa có dữ liệu." />
            ) : (
              <DataTable>
                <THead>
                  <TR>
                    <TH>Lớp</TH>
                    <TH align="right">Học phí phải thu</TH>
                    <TH align="right">Số buổi</TH>
                  </TR>
                </THead>
                <tbody>
                  {byClass.map((r, i) => (
                    <TR key={i}>
                      <TD className="font-medium">{cellVal(r, ["className", "name"])}</TD>
                      <TD align="right">{formatVND(numVal(r, ["tuitionDue", "tuitionGross"]))}</TD>
                      <TD align="right">{numVal(r, ["sessions", "count"]) ?? "—"}</TD>
                    </TR>
                  ))}
                </tbody>
              </DataTable>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
