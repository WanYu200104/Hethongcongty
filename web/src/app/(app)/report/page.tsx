"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DataTable,
  KpiGrid,
  PageHeader,
  TableSkeleton,
  THead,
  TH,
  TR,
  TD,
  VietnameseMonthPicker,
  formatVND,
  type KpiPanelItem,
  type MonthValue,
} from "@/components/primitives";
import { EmptyState, Menu as RowMenu } from "@/components/ui";

export const dynamic = "force-dynamic";

function fmtMoney(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "0đ";
  return `${Math.round(n).toLocaleString("vi-VN")}đ`;
}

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
    <section className="card p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">{title}</h2>
        <span className="shrink-0 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[13px] font-medium tabular-nums text-[var(--ink-secondary)]">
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
              <span className="text-[15px] font-medium tabular-nums text-[var(--ink-primary)]">
                {formatVND(row.value)}
              </span>
            </div>
            {row.barPct !== undefined && (
              <div
                aria-hidden="true"
                className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${Math.min(100, Math.max(0, row.barPct))}%` }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-[var(--border-default)] pt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
        <span>{footerLabel}</span>
        <span className="tabular-nums">{formatVND(footerValue)}</span>
      </div>
    </section>
  );
}

export default function ReportPage() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [basisOpen, setBasisOpen] = useState(false);

  // Form chi phí
  const [expName, setExpName] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expNote, setExpNote] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (m: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/report?month=${m}`, { credentials: "include" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không tải được báo cáo");
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được báo cáo");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(month);
  }, [month, load]);

  async function saveExpense() {
    const amount = Number(expAmount);
    if (!expName.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Nhập tên chi phí và số tiền hợp lệ (≥ 0).");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const url = editingId ? `/api/expenses/${editingId}` : "/api/expenses";
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, name: expName.trim(), amount, note: expNote.trim() || undefined }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không lưu được chi phí");
      setMsg(editingId ? "Đã cập nhật chi phí." : "Đã thêm chi phí.");
      setExpName("");
      setExpAmount("");
      setExpNote("");
      setEditingId(null);
      await load(month);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được chi phí");
    } finally {
      setBusy(false);
    }
  }

  function startEdit(e: Expense) {
    setEditingId(e.id);
    setExpName(e.name);
    setExpAmount(String(e.amount));
    setExpNote(e.note ?? "");
    setError("");
    setMsg("");
  }

  async function deleteExpense(id: number) {
    if (!confirm("Xóa chi phí này?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/expenses/${id}`, { method: "DELETE", credentials: "include" });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không xóa được chi phí");
      setMsg("Đã xóa chi phí.");
      await load(month);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được chi phí");
    } finally {
      setBusy(false);
    }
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

  const kpiItems: KpiPanelItem[] = [
    {
      label: "Doanh thu phải thu",
      value: formatVND(data?.grossRevenue),
      sub: "Học phí phải thu trong tháng.",
    },
    {
      label: "Lợi nhuận gộp",
      value: formatVND(data?.grossProfit),
      sub: grossMargin === null ? "—" : `Biên lợi nhuận gộp: ${pct(grossMargin)}`,
      tone: grossMargin !== null && grossMargin > 0 ? "positive" : "default",
    },
    {
      label: "Chi phí chung",
      value: formatVND(data?.commonCosts),
      sub: `${expenses.length} khoản chi phí trong tháng`,
    },
    {
      label: "Lợi nhuận thuần",
      value: formatVND(data?.netProfit),
      sub: netMargin === null ? "—" : `Biên lợi nhuận thuần: ${pct(netMargin)}`,
      tone: netMargin !== null && netMargin > 0 ? "positive" : "default",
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
      <PageHeader
        title="Báo cáo"
        actions={
          <>
            <VietnameseMonthPicker value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
            <button type="button" className="btn-ghost" disabled={!data} onClick={exportCsv}>
              Xuất CSV
            </button>
          </>
        }
      />

      {/* Cơ sở tính — banner thu gọn, mặc định đóng */}
      <div className="card px-4 py-3 text-[13.5px] leading-[1.45] text-[var(--ink-secondary)]">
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

      {error && (
        <p role="alert" className="text-[13.5px] text-[var(--danger)]">
          {error}
        </p>
      )}
      {msg && <p className="text-[13.5px] text-[var(--ink-secondary)]">{msg}</p>}

      {loading && (
        <TableSkeleton
          columns={[{ width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }]}
        />
      )}

      {!loading && data && (
        <>
          <KpiGrid items={kpiItems} />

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
                      label: "Chi phí thuê / vận hành phòng",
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
          <section className="card p-6">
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
                <button type="button" className="btn-primary" disabled={busy} onClick={saveExpense}>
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
                      <TD align="right">{fmtMoney(e.amount)}</TD>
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
                    <TD align="right">{fmtMoney(data.commonCosts)}</TD>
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
                      <TD align="right">{fmtMoney(numVal(r, ["tuitionDue", "tuitionGross", "tuition"]))}</TD>
                      <TD align="right">{fmtMoney(numVal(r, ["mgmtFee"]))}</TD>
                      <TD align="right">{fmtMoney(numVal(r, ["teacherSalary", "salary"]))}</TD>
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
                      <TD align="right">{fmtMoney(numVal(r, ["tuitionDue", "tuitionGross"]))}</TD>
                      <TD align="right">{numVal(r, ["sessions", "count"]) ?? "—"}</TD>
                    </TR>
                  ))}
                </tbody>
              </DataTable>
            )}
          </section>
        </>
      )}
    </div>
  );
}
