"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState, Select, apiFetch } from "@/components/ui";
import {
  DataTable,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
} from "@/components/primitives";
import { TopBarActions } from "@/components/TopBarActions";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import GlassSearchBubble from "@/components/ui/GlassSearchBubble";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import GlassSlideOverDrawer from "@/components/ui/GlassSlideOverDrawer";
import SoftKpiGrid from "@/components/ui/SoftKpiGrid";
import SoftKpiSkeleton from "@/components/ui/SoftKpiSkeleton";
import StatusBubble, { type StatusTone } from "@/components/ui/StatusBubble";
import { formatVND, VND } from "@/components/ui/format";

export const dynamic = "force-dynamic";

const METHODS = ["Tiền mặt", "Chuyển khoản", "Thầy/Cô"] as const;

function curMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthToValue(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}
function valueToMonth(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type StatRow = {
  studentId: number; code: string; studentName: string; className: string;
  due: number; paid: number; debt: number;
  methods?: Record<string, number>;
  [key: string]: unknown;
};
type Stats = {
  month: string; totalAmount: number; totalCount: number;
  byMethod: { method: string; count: number; amount: number }[];
  rows: StatRow[];
};
type Payment = { id: number; enrollmentId: number; studentName?: string; className: string; amount: number; date: string; method: string; note?: string };
type Klass = { id: number; name: string };

type RowStatus = "debt" | "paid" | "unpaid";
function rowStatus(r: StatRow): RowStatus {
  if ((r.debt || 0) > 0) return "debt";
  if ((r.paid || 0) > 0) return "paid";
  return "unpaid";
}
const ROW_STATUS_LABEL: Record<RowStatus, string> = {
  debt: "Còn nợ",
  paid: "Đã đóng đủ",
  unpaid: "Chưa đóng",
};
const ROW_STATUS_TONE: Record<RowStatus, StatusTone> = {
  debt: "red",
  paid: "green",
  unpaid: "slate",
};

/* "?" giải thích FIFO trong một câu ngắn, hiện khi di chuột / chạm. */
function FifoTip() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open ]);

  return (
    <span
      ref={ref}
      className="relative inline-flex align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="Tiền đóng được phân bổ như thế nào?"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="glass-bubble flex h-7 w-7 items-center justify-center rounded-full text-[13px] leading-none text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
      >
        ?
      </button>
      {open && (
        <span
          role="tooltip"
          className="glass-bubble-elevated absolute left-1/2 top-[calc(100%+8px)] z-30 w-max max-w-xs -translate-x-1/2 rounded-[16px] p-3 text-[13px] leading-snug text-[var(--ink-secondary)]"
        >
          Tiền đóng được phân bổ vào tháng nợ cũ nhất trước.
        </span>
      )}
    </span>
  );
}

export default function TuitionPage() {
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(curMonth());

  const statsQuery = useQuery({
    queryKey: ["tuition-stats", month],
    queryFn: () => apiFetch<Stats>(`/api/payment-stats?month=${month}`),
    placeholderData: keepPreviousData,
  });
  const paymentsQuery = useQuery({
    queryKey: ["tuition-payments", month],
    queryFn: () => apiFetch<Payment[]>(`/api/payments?month=${month}`).catch(() => [] as Payment[]),
    placeholderData: keepPreviousData,
  });
  const classesQuery = useQuery({
    queryKey: ["classes"],
    queryFn: () => apiFetch<Klass[]>("/api/classes"),
    placeholderData: keepPreviousData,
  });

  const stats = statsQuery.data ?? null;
  const payments = paymentsQuery.data ?? [];
  const classes = classesQuery.data ?? [];
  const loading = statsQuery.isPending;
  const err = statsQuery.isError
    ? (statsQuery.error instanceof Error ? statsQuery.error.message : "Không tải được thống kê học phí")
    : "";

  const [msg, setMsg] = useState("");
  const [formErr, setFormErr] = useState("");

  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [methodFilter, setMethodFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState("");

  const [editPayId, setEditPayId] = useState<number | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editMethod, setEditMethod] = useState<string>("Tiền mặt");
  const [editNote, setEditNote] = useState("");

  // drawer: chi tiết một học sinh/lớp
  const [drawerRow, setDrawerRow] = useState<StatRow | null>(null);
  const [quickAmount, setQuickAmount] = useState("");
  const [quickMethod, setQuickMethod] = useState<string>("Tiền mặt");
  const [quickNote, setQuickNote] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  async function refreshTuition() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tuition-stats", month] }),
      queryClient.invalidateQueries({ queryKey: ["tuition-payments", month] }),
    ]);
  }

  const bulkMutation = useMutation({
    mutationFn: (lines: { studentName: string; className: string; amount: number; method: string; note: string }[]) =>
      apiFetch<{ created?: number; errors?: { line: number; error: string }[] }>("/api/payments/bulk", {
        method: "POST",
        body: JSON.stringify({ lines }),
      }),
    onSuccess: async (r, lines) => {
      setBulkResult(`Đã thêm ${r.created ?? lines.length} khoản. ${(r.errors || []).map((x) => `Dòng ${x.line}: ${x.error}`).join(" ")}`);
      setBulkText("");
      await refreshTuition();
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không thêm được hàng loạt"),
  });

  const editPaymentMutation = useMutation({
    mutationFn: (body: { id: number; amount: number; date: string; method: string; note: string }) =>
      apiFetch(`/api/payments/${body.id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      setEditPayId(null);
      setMsg("Đã sửa khoản đóng.");
      await refreshTuition();
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không sửa được khoản đóng"),
  });

  const deletePaymentMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/payments/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      setMsg("Đã xóa khoản đóng.");
      await refreshTuition();
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không xóa được khoản đóng"),
  });

  const quickPaymentMutation = useMutation({
    mutationFn: (body: { studentName: string; className: string; amount: number; method: string; note: string }) =>
      apiFetch("/api/payments/bulk", {
        method: "POST",
        body: JSON.stringify({ lines: [body] }),
      }),
    onSuccess: async () => {
      setMsg("Đã thêm khoản đóng.");
      setQuickAmount("");
      setQuickNote("");
      await refreshTuition();
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không thêm được khoản đóng"),
  });

  /* "/" focus ô tìm kiếm. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      searchWrapRef.current?.querySelector("input")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const classNames = useMemo(() => {
    const s = new Set<string>();
    (stats?.rows || []).forEach((r) => r.className && s.add(r.className));
    return [...s].sort((a, b) => a.localeCompare(b, "vi"));
  }, [stats]);

  const filteredRows = useMemo(() => {
    return (stats?.rows || []).filter((r) => {
      if (classFilter && r.className !== classFilter) return false;
      if (q && !`${r.studentName} ${r.code}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (methodFilter) {
        const methods = r.methods || {};
        if (!((methods[methodFilter] ?? 0) > 0)) return false;
      }
      if (statusFilter && rowStatus(r) !== statusFilter) return false;
      return true;
    });
  }, [stats, classFilter, methodFilter, statusFilter, q]);

  const filteredTotals = useMemo(() => ({
    due: filteredRows.reduce((a, r) => a + (r.due || 0), 0),
    paid: filteredRows.reduce((a, r) => a + (r.paid || 0), 0),
    debt: filteredRows.reduce((a, r) => a + (r.debt || 0), 0),
    count: filteredRows.length,
    /* Số lượt (học sinh × lớp) thực sự nhận được tiền phân bổ trong tháng —
       đây là số khoản đóng đứng sau tổng "Đã thu", không phải số khoản có
       ngày đóng trong tháng (tháng 12 là 0 khoản theo ngày đóng dù đã thu
       hơn 200 triệu từ tiền đóng các tháng trước). Đếm theo dòng nên không
       bao giờ bằng 0 khi tổng đã thu > 0. */
    paidRows: filteredRows.filter((r) => (r.paid || 0) > 0).length,
    debtRows: filteredRows.filter((r) => (r.debt || 0) > 0).length,
  }), [filteredRows]);

  const completionRate = filteredTotals.due > 0
    ? `${Math.round((filteredTotals.paid / filteredTotals.due) * 100)}%`
    : "—";
  const completionPct = filteredTotals.due > 0
    ? (filteredTotals.paid / filteredTotals.due) * 100
    : 0;

  /* Ngày đóng gần nhất của từng học sinh/lớp trong tháng (từ danh sách khoản đóng đã tải). */
  const latestPayDate = useMemo(() => {
    const m = new Map<string, string>();
    payments.forEach((p) => {
      const k = `${p.studentName || ""}|${p.className}`;
      if (!m.has(k) || (p.date || "") > (m.get(k) || "")) m.set(k, p.date);
    });
    return m;
  }, [payments]);

  function exportCsv() {
    if (!stats) return;
    const header = ["Tháng", "Mã HS", "Học sinh", "Lớp", "Phải đóng (đ)", "Đã đóng (đ)", "Còn nợ (đ)", ...METHODS.map((m) => `Đã đóng ${m} (đ)`)];
    const lines = filteredRows.map((r) => [
      stats.month, r.code, r.studentName, r.className,
      String(r.due ?? 0), String(r.paid ?? 0), String(r.debt ?? 0),
      ...METHODS.map((m) => String((r.methods || {})[m] ?? "")),
    ]);
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [header, ...lines].map((row) => row.map(esc).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thong-ke-hoc-phi-${stats.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function submitBulk(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(""); setBulkResult("");
    const lines = bulkText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [studentName = "", className = "", amountRaw = "", method = "", note = ""] = l.split(";").map((x) => x.trim());
      return { studentName, className, amount: Number(amountRaw), method, note };
    });
    const bad = lines.find((l) => !l.studentName || !l.className || !(l.amount > 0) || !METHODS.includes(l.method as (typeof METHODS)[number]));
    if (bad) { setFormErr("Mỗi dòng phải đúng dạng: Họ tên; Tên lớp; Số tiền; Hình thức (Tiền mặt/Chuyển khoản/Thầy/Cô); Ghi chú"); return; }
    bulkMutation.mutate(lines);
  }

  function saveEditPayment() {
    if (!editPayId) return;
    const amount = Number(editAmount);
    if (!(amount > 0)) { setFormErr("Số tiền phải > 0."); return; }
    setFormErr(""); setMsg("");
    editPaymentMutation.mutate({ id: editPayId, amount, date: editDate, method: editMethod, note: editNote });
  }

  function deletePayment(id: number) {
    if (!confirm("Xóa khoản đóng này? Số tiền phân bổ sẽ được tính lại.")) return;
    setFormErr(""); setMsg("");
    deletePaymentMutation.mutate(id);
  }

  function openDrawer(r: StatRow) {
    setDrawerRow(r);
    setQuickAmount("");
    setQuickMethod("Tiền mặt");
    setQuickNote("");
    setFormErr("");
  }

  function submitQuickPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!drawerRow) return;
    const amount = Number(quickAmount);
    if (!(amount > 0)) { setFormErr("Số tiền phải > 0."); return; }
    setFormErr(""); setMsg("");
    setQuickSaving(true);
    // Dùng chung API nhập hàng loạt với một dòng duy nhất.
    quickPaymentMutation.mutate({
      studentName: drawerRow.studentName,
      className: drawerRow.className,
      amount,
      method: quickMethod,
      note: quickNote,
    }, {
      onSettled: () => setQuickSaving(false),
    });
  }

  const drawerPayments = useMemo(() => {
    if (!drawerRow) return [];
    return payments.filter((p) => p.studentName === drawerRow.studentName && p.className === drawerRow.className);
  }, [payments, drawerRow]);

  const anyFilterActive = classFilter !== null || methodFilter !== null || statusFilter !== null || q !== "";

  return (
    <div className="space-y-4">
      <TopBarActions>
        <GlassMonthStepper value={monthToValue(month)} onChange={(v) => setMonth(valueToMonth(v))} />
        <button className="btn-ghost" onClick={exportCsv} disabled={!stats}>
          Xuất CSV
        </button>
        <button className="btn-primary" onClick={() => setBulkOpen((v) => !v)}>
          Thêm học phí hàng loạt
        </button>
      </TopBarActions>

      <div className="flex items-center gap-2">
        <h1 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.025em] text-[var(--ink-primary)]">
          Thống kê học phí
        </h1>
        <FifoTip />
      </div>

      {(formErr || err) && <p className="text-sm text-[var(--danger)]">{formErr || err}</p>}
      {msg && <p className="text-sm text-[var(--ink-secondary)]">{msg}</p>}

      {bulkOpen && (
        <form onSubmit={submitBulk} className="soft-panel space-y-3 rounded-[22px] p-5">
          <h3 className="font-semibold text-[var(--ink-primary)]">Thêm học phí hàng loạt</h3>
          <p className="text-xs text-[var(--ink-muted)]">Mỗi dòng một khoản, đúng dạng: <code>Họ tên; Tên lớp; Số tiền; Hình thức; Ghi chú</code> — Hình thức chỉ: Tiền mặt / Chuyển khoản / Thầy/Cô. Ngày đóng mặc định hôm nay ({todayStr()}).</p>
          <textarea className="input min-h-[120px] font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1500000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
          <button className="btn-primary">Thêm hàng loạt</button>
          {bulkResult && <p className="text-sm text-[var(--ink-secondary)]">{bulkResult}</p>}
        </form>
      )}

      {/* ---------- Unified filter bar ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div ref={searchWrapRef}>
          <GlassSearchBubble
            value={q}
            onChange={setQ}
            placeholder="Tìm học sinh, mã HS…"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlassFilterPill
            label="Lớp"
            value={classFilter}
            options={classNames.map((c) => ({ value: c, label: c }))}
            onChange={(v) => setClassFilter(v)}
          />
          <GlassFilterPill
            label="Hình thức"
            value={methodFilter}
            options={METHODS.map((m) => ({ value: m, label: m }))}
            onChange={(v) => setMethodFilter(v)}
          />
          <GlassFilterPill
            label="Trạng thái"
            value={statusFilter}
            options={[
              { value: "debt", label: "Còn nợ" },
              { value: "paid", label: "Đã đóng đủ" },
              { value: "unpaid", label: "Chưa đóng" },
            ]}
            onChange={(v) => setStatusFilter(v)}
          />
          {anyFilterActive && (
            <button
              type="button"
              onClick={() => { setClassFilter(null); setMethodFilter(null); setStatusFilter(null); setQ(""); }}
              className="whitespace-nowrap text-[13px] font-medium text-[var(--ink-secondary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <>
          <SoftKpiSkeleton />
          <TableSkeleton
            columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-24" }]}
            rows={8}
          />
        </>
      ) : !stats ? (
        <EmptyState
          title={err || "Không có dữ liệu."}
          action={
            <button type="button" onClick={() => statsQuery.refetch()} className="btn-primary">
              Tải lại
            </button>
          }
        />
      ) : (
        <>
          <SoftKpiGrid
            items={[
              { label: "Phải thu", value: <VND value={filteredTotals.due} />, sub: `${filteredTotals.count} lượt học trong tháng` },
              { label: "Đã thu", value: <VND value={filteredTotals.paid} />, sub: `${filteredTotals.paidRows} lượt đã đóng` },
              {
                label: "Còn nợ",
                value: <VND value={filteredTotals.debt} className={filteredTotals.debt > 0 ? "text-[var(--semantic-danger)]" : undefined} />,
                sub: `${filteredTotals.debtRows} lượt chưa hoàn tất`,
              },
              {
                label: "Tỷ lệ thu",
                value: completionRate,
                progress: completionPct,
                progressCaption: filteredTotals.due > 0
                  ? `Đã thu ${formatVND(filteredTotals.paid)} trên ${formatVND(filteredTotals.due)}`
                  : "Chưa phát sinh học phí",
              },
            ]}
          />

          {(stats.byMethod || []).length > 0 && (
            <p className="text-[13px] text-[var(--ink-muted)]">
              {(stats.byMethod || []).map((m) => (
                <span key={m.method} className="mr-4">
                  {m.method}: <strong className="tnum font-medium text-[var(--ink-secondary)]">{formatVND(m.amount)}</strong>{" "}
                  <span className="tnum">({m.count} khoản)</span>
                </span>
              ))}
            </p>
          )}

          {filteredRows.length === 0 ? (
            <EmptyState title="Không có dòng nào khớp bộ lọc." />
          ) : (
            <div className="soft-panel overflow-hidden rounded-[22px]">
            <DataTable>
              <THead>
                <TR>
                  <TH>Học sinh</TH>
                  <TH align="right">Học phí</TH>
                  <TH align="right">Đã đóng</TH>
                  <TH align="right">Còn nợ</TH>
                  <TH>Hình thức &amp; ngày đóng</TH>
                  <TH>Trạng thái</TH>
                </TR>
              </THead>
              <tbody>
                {filteredRows.map((r) => {
                  const st = rowStatus(r);
                  const methodLines = METHODS.filter((m) => (r.methods || {})[m] > 0);
                  const latest = latestPayDate.get(`${r.studentName}|${r.className}`);
                  return (
                    <TR key={`${r.studentId}-${r.className}`} onClick={() => openDrawer(r)}>
                      <TD>
                        <div className="text-[15px] font-semibold text-[var(--ink-primary)]">{r.studentName}</div>
                        <div className="mt-0.5 text-[12.5px] tnum text-[var(--ink-muted)]">
                          {r.code} · {r.className}
                        </div>
                      </TD>
                      <TD align="right"><span className="tnum">{formatVND(r.due)}</span></TD>
                      <TD align="right"><span className="tnum">{formatVND(r.paid)}</span></TD>
                      <TD align="right">
                        <span className={`tnum font-medium ${r.debt > 0 ? "text-[var(--danger)]" : "text-[var(--ink-muted)]"}`}>
                          {formatVND(r.debt)}
                        </span>
                      </TD>
                      <TD>
                        {methodLines.length > 0 ? (
                          <>
                            <div className="tnum">
                              {methodLines.map((m) => `${m} ${formatVND((r.methods || {})[m])}`).join(" · ")}
                            </div>
                            {latest && (
                              <div className="mt-0.5 text-[12.5px] tnum text-[var(--ink-muted)]">
                                Gần nhất {latest}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-[var(--ink-muted)]">—</span>
                        )}
                      </TD>
                      <TD>
                        <StatusBubble tone={ROW_STATUS_TONE[st]}>{ROW_STATUS_LABEL[st]}</StatusBubble>
                      </TD>
                    </TR>
                  );
                })}
              </tbody>
            </DataTable>
            </div>
          )}

          <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
              Khoản đóng trong tháng {stats.month} (sửa/xóa được)
            </h3>
            {paymentsQuery.isPending ? (
              <TableSkeleton
                columns={[{ width: "w-1/6" }, { width: "w-1/4" }, { width: "w-1/6" }, { width: "w-1/6" }, { width: "w-1/6" }, { width: "w-1/6" }]}
                rows={5}
              />
            ) : payments.length === 0 ? (
              <EmptyState title="Chưa có khoản đóng nào trong tháng." />
            ) : (
              <div className="soft-panel overflow-hidden rounded-[22px]">
              <DataTable>
                <THead>
                  <TR>
                    <TH>Ngày</TH>
                    <TH>Học sinh</TH>
                    <TH>Lớp</TH>
                    <TH align="right">Số tiền</TH>
                    <TH>Hình thức</TH>
                    <TH>Ghi chú</TH>
                    <TH align="right">Hành động</TH>
                  </TR>
                </THead>
                <tbody>
                  {payments.map((p) => (
                    <TR key={p.id}>
                      <TD>
                        <span className="tnum">{p.date}</span>
                      </TD>
                      <TD>{p.studentName || "—"}</TD>
                      <TD>{p.className}</TD>
                      <TD align="right">
                        {editPayId === p.id ? (
                          <input className="input w-32 text-right" type="number" min={1} value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                        ) : <span className="tnum">{formatVND(p.amount)}</span>}
                      </TD>
                      <TD>
                        {editPayId === p.id ? (
                          <Select
                            value={editMethod}
                            options={METHODS.map((m) => ({ value: m, label: m }))}
                            onChange={(v) => setEditMethod(String(v))}
                            ariaLabel="Chọn hình thức"
                            className="w-36"
                          />
                        ) : p.method}
                      </TD>
                      <TD>
                        {editPayId === p.id ? (
                          <span className="flex gap-2">
                            <input className="input w-32" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                            <input className="input w-40" value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Ghi chú" />
                          </span>
                        ) : (p.note || "—")}
                      </TD>
                      <TD align="right" className="whitespace-nowrap">
                        {editPayId === p.id ? (
                          <>
                            <button className="mr-3 text-[var(--ink-primary)] underline" onClick={saveEditPayment}>Lưu</button>
                            <button className="text-[var(--ink-muted)] underline" onClick={() => setEditPayId(null)}>Hủy</button>
                          </>
                        ) : (
                          <>
                            <button className="mr-3 text-[var(--ink-primary)] underline" onClick={() => { setEditPayId(p.id); setEditAmount(String(p.amount)); setEditDate(p.date); setEditMethod(p.method); setEditNote(p.note || ""); }}>Sửa</button>
                            <button className="text-[var(--danger)] underline" onClick={() => deletePayment(p.id)}>Xóa</button>
                          </>
                        )}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </DataTable>
              </div>
            )}
            <p className="text-xs text-[var(--ink-muted)]">Sửa/xóa khoản đóng sẽ tự tải lại thống kê phía trên. Lớp của khoản đóng lấy theo ghi danh; đổi lớp của khoản đóng thực hiện ở hồ sơ học sinh.</p>
          </section>
        </>
      )}

      <GlassSlideOverDrawer
        open={drawerRow !== null}
        onClose={() => setDrawerRow(null)}
        title={drawerRow ? drawerRow.studentName : ""}
      >
        {drawerRow && (
          <div className="space-y-5 text-[13.5px] leading-[1.45]">
            <div>
              <p className="tnum text-[var(--ink-secondary)]">
                {drawerRow.code} · {drawerRow.className}
              </p>
              <div className="mt-2 flex gap-6 tnum">
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Học phí</span>
                  {formatVND(drawerRow.due)}
                </span>
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Đã đóng</span>
                  {formatVND(drawerRow.paid)}
                </span>
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Còn nợ</span>
                  <span className={drawerRow.debt > 0 ? "font-medium text-[var(--danger)]" : ""}>{formatVND(drawerRow.debt)}</span>
                </span>
              </div>
              <Link
                className="mt-3 inline-flex items-center gap-1 font-medium text-[var(--ink-primary)] hover:underline"
                href={`/students/${drawerRow.studentId}`}
              >
                Xem hồ sơ đầy đủ →
              </Link>
            </div>

            <div>
              <p className="label">Lịch sử đóng tiền trong tháng {month}</p>
              {drawerPayments.length === 0 ? (
                <p className="text-[var(--ink-muted)]">Chưa có khoản đóng nào trong tháng.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {drawerPayments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span>
                        <span className="block tnum">{formatVND(p.amount)}</span>
                        <span className="text-[12.5px] text-[var(--ink-muted)]">
                          {p.method}
                          {p.note ? ` · ${p.note}` : ""}
                        </span>
                      </span>
                      <span className="tnum text-[12.5px] text-[var(--ink-muted)]">{p.date}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form onSubmit={submitQuickPayment} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <p className="label">Thêm khoản đóng</p>
              <div>
                <label className="label">Số tiền (đ) *</label>
                <input className="input" type="number" min={1} value={quickAmount} onChange={(e) => setQuickAmount(e.target.value)} placeholder="vd: 1500000" />
              </div>
              <div>
                <label className="label">Hình thức</label>
                <Select
                  value={quickMethod}
                  options={METHODS.map((m) => ({ value: m, label: m }))}
                  onChange={(v) => setQuickMethod(String(v))}
                  ariaLabel="Chọn hình thức"
                />
              </div>
              <p className="text-xs text-[var(--ink-muted)]">Ngày đóng mặc định hôm nay ({todayStr()}).</p>
              <div>
                <label className="label">Ghi chú</label>
                <input className="input" value={quickNote} onChange={(e) => setQuickNote(e.target.value)} placeholder="Ghi chú" />
              </div>
              {formErr && <p className="text-sm text-[var(--danger)]">{formErr}</p>}
              <button className="btn-primary" disabled={quickSaving}>
                {quickSaving ? "Đang lưu…" : "Thêm khoản đóng"}
              </button>
            </form>

            <p className="tnum border-t border-[var(--border-subtle)] pt-4 text-[13px] text-[var(--ink-muted)]">
              Còn nợ: <span className={drawerRow.debt > 0 ? "font-medium text-[var(--danger)]" : ""}>{formatVND(drawerRow.debt)}</span>
            </p>
          </div>
        )}
      </GlassSlideOverDrawer>
    </div>
  );
}
