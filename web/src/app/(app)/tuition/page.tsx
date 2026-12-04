"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { EmptyState, Select } from "@/components/ui";
import {
  DataTable,
  FilterBar,
  InfoTip,
  KpiGrid,
  PageHeader,
  SlideOverDrawer,
  StatusDot,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
  VietnameseMonthPicker,
  formatVND,
  type MonthValue,
} from "@/components/primitives";

export const dynamic = "force-dynamic";

const METHODS = ["Tiền mặt", "Chuyển khoản", "Thầy/Cô"] as const;

function fmt(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("vi-VN") + "đ";
}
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
async function api<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "include", ...opts });
  const j = await res.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.error || `Lỗi ${res.status}`);
  return j.data as T;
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
const ROW_STATUS_TONE: Record<RowStatus, "positive" | "danger" | "neutral"> = {
  debt: "danger",
  paid: "positive",
  unpaid: "neutral",
};

export default function TuitionPage() {
  const [month, setMonth] = useState(curMonth());
  const [stats, setStats] = useState<Stats | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [classes, setClasses] = useState<Klass[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [classFilter, setClassFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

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

  async function load(m = month) {
    setLoading(true);
    setErr("");
    try {
      const [s, p] = await Promise.all([
        api<Stats>(`/api/payment-stats?month=${m}`),
        api<Payment[]>(`/api/payments?month=${m}`).catch(() => [] as Payment[]),
      ]);
      setStats(s);
      setPayments(p);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được thống kê học phí");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api<Klass[]>("/api/classes").then(setClasses).catch(() => {});
    load(month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  /* "/" focus ô tìm kiếm. */
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      searchRef.current?.focus();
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
  }), [filteredRows]);

  const completionRate = filteredTotals.due > 0
    ? `${Math.round((filteredTotals.paid / filteredTotals.due) * 100)}%`
    : "—";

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

  async function submitBulk(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBulkResult("");
    const lines = bulkText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [studentName = "", className = "", amountRaw = "", method = "", note = ""] = l.split(";").map((x) => x.trim());
      return { studentName, className, amount: Number(amountRaw), method, note };
    });
    const bad = lines.find((l) => !l.studentName || !l.className || !(l.amount > 0) || !METHODS.includes(l.method as (typeof METHODS)[number]));
    if (bad) { setErr("Mỗi dòng phải đúng dạng: Họ tên; Tên lớp; Số tiền; Hình thức (Tiền mặt/Chuyển khoản/Thầy/Cô); Ghi chú"); return; }
    try {
      const r = await api<{ created?: number; errors?: { line: number; error: string }[] }>("/api/payments/bulk", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines }),
      });
      setBulkResult(`Đã thêm ${r.created ?? lines.length} khoản. ${(r.errors || []).map((x) => `Dòng ${x.line}: ${x.error}`).join(" ")}`);
      setBulkText("");
      await load(); // tự cập nhật thống kê sau khi nhập tiền
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không thêm được hàng loạt"); }
  }

  async function saveEditPayment() {
    if (!editPayId) return;
    const amount = Number(editAmount);
    if (!(amount > 0)) { setErr("Số tiền phải > 0."); return; }
    setErr(""); setMsg("");
    try {
      await api(`/api/payments/${editPayId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editPayId, amount, date: editDate, method: editMethod, note: editNote }),
      });
      setEditPayId(null);
      setMsg("Đã sửa khoản đóng.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không sửa được khoản đóng"); }
  }

  async function deletePayment(id: number) {
    if (!confirm("Xóa khoản đóng này? Số tiền phân bổ sẽ được tính lại.")) return;
    setErr(""); setMsg("");
    try {
      await api(`/api/payments/${id}`, { method: "DELETE" });
      setMsg("Đã xóa khoản đóng.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không xóa được khoản đóng"); }
  }

  function openDrawer(r: StatRow) {
    setDrawerRow(r);
    setQuickAmount("");
    setQuickMethod("Tiền mặt");
    setQuickNote("");
    setErr("");
  }

  async function submitQuickPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!drawerRow) return;
    const amount = Number(quickAmount);
    if (!(amount > 0)) { setErr("Số tiền phải > 0."); return; }
    setErr(""); setMsg("");
    setQuickSaving(true);
    try {
      // Dùng chung API nhập hàng loạt với một dòng duy nhất.
      await api("/api/payments/bulk", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: [{
            studentName: drawerRow.studentName,
            className: drawerRow.className,
            amount,
            method: quickMethod,
            note: quickNote,
          }],
        }),
      });
      setMsg("Đã thêm khoản đóng.");
      setQuickAmount("");
      setQuickNote("");
      await load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Không thêm được khoản đóng");
    } finally {
      setQuickSaving(false);
    }
  }

  const drawerPayments = useMemo(() => {
    if (!drawerRow) return [];
    return payments.filter((p) => p.studentName === drawerRow.studentName && p.className === drawerRow.className);
  }, [payments, drawerRow]);

  const anyFilterActive = classFilter !== "" || methodFilter !== "" || statusFilter !== "" || q !== "";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Thống kê học phí"
        info={
          <InfoTip>
            Quy tắc FIFO: tiền đóng phân bổ vào tháng nợ cũ nhất trước.
            Một trang thống kê duy nhất — mọi con số lấy từ cùng một nguồn và tự cập nhật ngay sau khi thêm/sửa/xóa khoản đóng.
          </InfoTip>
        }
        actions={
          <>
            <button className="btn-ghost" onClick={exportCsv} disabled={!stats}>
              Xuất CSV
            </button>
            <button className="btn-primary" onClick={() => setBulkOpen((v) => !v)}>
              Thêm học phí hàng loạt
            </button>
          </>
        }
      />

      {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
      {msg && <p className="text-sm text-[var(--ink-secondary)]">{msg}</p>}

      {bulkOpen && (
        <form onSubmit={submitBulk} className="card space-y-3 p-5">
          <h3 className="font-semibold text-[var(--ink-primary)]">Thêm học phí hàng loạt</h3>
          <p className="text-xs text-[var(--ink-muted)]">Mỗi dòng một khoản, đúng dạng: <code>Họ tên; Tên lớp; Số tiền; Hình thức; Ghi chú</code> — Hình thức chỉ: Tiền mặt / Chuyển khoản / Thầy/Cô. Ngày đóng mặc định hôm nay ({todayStr()}).</p>
          <textarea className="input min-h-[120px] font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1500000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
          <button className="btn-primary">Thêm hàng loạt</button>
          {bulkResult && <p className="text-sm text-[var(--ink-secondary)]">{bulkResult}</p>}
        </form>
      )}

      <FilterBar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <VietnameseMonthPicker value={monthToValue(month)} onChange={(v) => setMonth(valueToMonth(v))} />
          <input
            ref={searchRef}
            className="input w-56"
            placeholder="Tìm học sinh, mã HS…  ( / )"
            aria-label="Tìm học sinh, mã HS"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={classFilter}
            options={[
              { value: "", label: "Tất cả lớp" },
              ...classNames.map((c) => ({ value: c, label: c })),
            ]}
            onChange={(v) => setClassFilter(String(v))}
            buttonContent={classFilter ? `Lớp: ${classFilter}` : "Lớp: Tất cả"}
            activeDot={classFilter !== ""}
            ariaLabel="Lọc theo lớp"
            className="w-44"
          />
          <Select
            value={methodFilter}
            options={[
              { value: "", label: "Tất cả hình thức" },
              ...METHODS.map((m) => ({ value: m, label: m })),
            ]}
            onChange={(v) => setMethodFilter(String(v))}
            buttonContent={methodFilter ? `Hình thức: ${methodFilter}` : "Hình thức: Tất cả"}
            activeDot={methodFilter !== ""}
            ariaLabel="Lọc theo hình thức"
            className="w-44"
          />
          <Select
            value={statusFilter}
            options={[
              { value: "", label: "Tất cả trạng thái" },
              { value: "debt", label: "Còn nợ" },
              { value: "paid", label: "Đã đóng đủ" },
              { value: "unpaid", label: "Chưa đóng" },
            ]}
            onChange={(v) => setStatusFilter(String(v))}
            buttonContent={statusFilter ? `Trạng thái: ${ROW_STATUS_LABEL[statusFilter as RowStatus]}` : "Trạng thái: Tất cả"}
            activeDot={statusFilter !== ""}
            ariaLabel="Lọc theo trạng thái"
            className="w-44"
          />
          {anyFilterActive && (
            <button
              type="button"
              onClick={() => { setClassFilter(""); setMethodFilter(""); setStatusFilter(""); setQ(""); }}
              className="whitespace-nowrap text-[13px] font-medium text-[var(--ink-secondary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </FilterBar>

      {loading ? (
        <TableSkeleton
          columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-24" }]}
          rows={8}
        />
      ) : !stats ? (
        <EmptyState title={err || "Không có dữ liệu."} />
      ) : (
        <>
          <KpiGrid
            items={[
              { label: "Phải thu", value: formatVND(filteredTotals.due), sub: `${filteredTotals.count} học sinh/lớp` },
              { label: "Đã thu", value: formatVND(filteredTotals.paid), sub: `${stats.totalCount} khoản đóng` },
              { label: "Còn nợ", value: formatVND(filteredTotals.debt), tone: filteredTotals.debt > 0 ? "danger" : "default" },
              { label: "Tỷ lệ thu", value: completionRate, tone: completionRate === "100%" ? "positive" : "default" },
            ]}
          />

          {(stats.byMethod || []).length > 0 && (
            <p className="text-[13px] text-[var(--ink-muted)]">
              {(stats.byMethod || []).map((m) => (
                <span key={m.method} className="mr-4">
                  {m.method}: <strong className="font-medium tabular-nums text-[var(--ink-secondary)]">{fmt(m.amount)}</strong>{" "}
                  <span className="tabular-nums">({m.count} khoản)</span>
                </span>
              ))}
            </p>
          )}

          {filteredRows.length === 0 ? (
            <EmptyState title="Không có dòng nào khớp bộ lọc." />
          ) : (
            <div className="card overflow-hidden">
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
                        <div className="font-medium text-[var(--ink-primary)]">{r.studentName}</div>
                        <div className="mt-0.5 text-[12.5px] tabular-nums text-[var(--ink-muted)]">
                          {r.code} · {r.className}
                        </div>
                      </TD>
                      <TD align="right">{fmt(r.due)}</TD>
                      <TD align="right">{fmt(r.paid)}</TD>
                      <TD align="right">
                        <span className={`font-medium tabular-nums ${r.debt > 0 ? "text-[var(--danger)]" : "text-[var(--ink-muted)]"}`}>
                          {fmt(r.debt)}
                        </span>
                      </TD>
                      <TD>
                        {methodLines.length > 0 ? (
                          <>
                            <div className="tabular-nums">
                              {methodLines.map((m) => `${m} ${fmt((r.methods || {})[m])}`).join(" · ")}
                            </div>
                            {latest && (
                              <div className="mt-0.5 text-[12.5px] tabular-nums text-[var(--ink-muted)]">
                                Gần nhất {latest}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-[var(--ink-muted)]">—</span>
                        )}
                      </TD>
                      <TD>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <StatusDot tone={ROW_STATUS_TONE[st]} />
                          {ROW_STATUS_LABEL[st]}
                        </span>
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
            {payments.length === 0 ? (
              <EmptyState title="Chưa có khoản đóng nào trong tháng." />
            ) : (
              <div className="card overflow-hidden">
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
                        <span className="tabular-nums">{p.date}</span>
                      </TD>
                      <TD>{p.studentName || "—"}</TD>
                      <TD>{p.className}</TD>
                      <TD align="right">
                        {editPayId === p.id ? (
                          <input className="input w-32 text-right" type="number" min={1} value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                        ) : fmt(p.amount)}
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

      <SlideOverDrawer
        open={drawerRow !== null}
        onClose={() => setDrawerRow(null)}
        title={drawerRow ? drawerRow.studentName : ""}
        footer={
          drawerRow ? (
            <p className="tabular-nums text-[13px] text-[var(--ink-muted)]">
              Còn nợ: <span className={drawerRow.debt > 0 ? "font-medium text-[var(--danger)]" : ""}>{fmt(drawerRow.debt)}</span>
            </p>
          ) : undefined
        }
      >
        {drawerRow && (
          <div className="space-y-5 text-[13.5px] leading-[1.45]">
            <div>
              <p className="tabular-nums text-[var(--ink-secondary)]">
                {drawerRow.code} · {drawerRow.className}
              </p>
              <div className="mt-2 flex gap-6 tabular-nums">
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Học phí</span>
                  {fmt(drawerRow.due)}
                </span>
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Đã đóng</span>
                  {fmt(drawerRow.paid)}
                </span>
                <span>
                  <span className="block text-xs text-[var(--ink-muted)]">Còn nợ</span>
                  <span className={drawerRow.debt > 0 ? "font-medium text-[var(--danger)]" : ""}>{fmt(drawerRow.debt)}</span>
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
                        <span className="block tabular-nums">{fmt(p.amount)}</span>
                        <span className="text-[12.5px] text-[var(--ink-muted)]">
                          {p.method}
                          {p.note ? ` · ${p.note}` : ""}
                        </span>
                      </span>
                      <span className="tabular-nums text-[12.5px] text-[var(--ink-muted)]">{p.date}</span>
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
              {err && <p className="text-sm text-[var(--danger)]">{err}</p>}
              <button className="btn-primary" disabled={quickSaving}>
                {quickSaving ? "Đang lưu…" : "Thêm khoản đóng"}
              </button>
            </form>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
