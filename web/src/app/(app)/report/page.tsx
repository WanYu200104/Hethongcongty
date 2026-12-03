"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DataTable,
  LedgerMetricStrip,
  PageHeader,
  TableSkeleton,
  THead,
  TH,
  TR,
  TD,
  VietnameseMonthPicker,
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

interface ReportData {
  month: string;
  grossRevenue?: number;
  grossProfit?: number;
  commonCosts?: number;
  netProfit?: number;
  selfOpened?: Record<string, unknown>;
  linked?: Record<string, unknown>;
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

export default function ReportPage() {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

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
    lines.push(["Bao cao thang", data.month]);
    lines.push([]);
    lines.push(["Chi tieu", "So tien (VND)"]);
    lines.push(["Doanh thu (hoc phi phai thu)", data.grossRevenue ?? 0]);
    lines.push(["Loi nhuan gop", data.grossProfit ?? 0]);
    lines.push(["Chi phi chung", data.commonCosts ?? 0]);
    lines.push(["Loi nhuan thuan", data.netProfit ?? 0]);
    lines.push([]);
    lines.push(["Chi phi chung chi tiet"]);
    lines.push(["Ten chi phi", "So tien (VND)", "Ghi chu"]);
    for (const e of data.expenses ?? []) {
      lines.push([e.name, e.amount, e.note ?? ""]);
    }
    lines.push([]);
    lines.push(["Theo giao vien"]);
    lines.push(["Giao vien", "Hoc phi phai thu", "Phi quan ly", "Luong"]);
    for (const r of data.byTeacher ?? []) {
      lines.push([
        cellVal(r, ["staffName", "teacherName", "name"]),
        numVal(r, ["tuitionDue", "tuitionGross"]) ?? 0,
        numVal(r, ["mgmtFee"]) ?? 0,
        numVal(r, ["teacherSalary", "salary"]) ?? 0,
      ]);
    }
    lines.push([]);
    lines.push(["Theo lop"]);
    lines.push(["Lop", "Hoc phi phai thu", "So buoi"]);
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

      {/* Cảnh báo cơ sở tính — H4 */}
      <div className="border-b border-[var(--border-subtle)] pb-4 text-[13.5px] leading-[1.45] text-[var(--ink-secondary)]">
        <p className="font-medium text-[var(--ink-primary)]">Lưu ý về cơ sở tính</p>
        <p className="mt-1">
          Báo cáo trên web này tính theo <strong>HỌC PHÍ PHẢI THU</strong> (tổng học
          phí các lớp phải đóng trong tháng, kể cả phần chưa thu). Báo cáo Word tháng
          đã chốt tính theo <strong>tiền đã thu thật</strong> — vì vậy hai báo cáo
          cùng một tháng sẽ cho con số khác nhau, đó là khác biệt về cơ sở tính chứ
          không phải sai sót. Chi phí chung phải nhập đúng tháng — kiểm tra lại trước
          khi chốt số.
        </p>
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
          <LedgerMetricStrip
            items={[
              { label: "Doanh thu (phải thu)", value: fmtMoney(data.grossRevenue), sub: "Học phí phải thu trong tháng." },
              { label: "Lợi nhuận gộp", value: fmtMoney(data.grossProfit), sub: "Doanh thu − lương GV/TA − tiền phòng tự mở." },
              { label: "Chi phí chung", value: fmtMoney(data.commonCosts), sub: "Tổng các khoản chi phí chung của tháng." },
              { label: "Lợi nhuận thuần", value: fmtMoney(data.netProfit), sub: "Lợi nhuận gộp − chi phí chung." },
            ]}
          />

          {(data.selfOpened || data.linked) && (
            <div className="grid gap-8 md:grid-cols-2">
              {data.selfOpened && (
                <section>
                  <h2 className="mb-2 text-[15px] font-semibold text-[var(--ink-primary)]">Lớp tự mở</h2>
                  <SummaryObject obj={data.selfOpened} />
                </section>
              )}
              {data.linked && (
                <section>
                  <h2 className="mb-2 text-[15px] font-semibold text-[var(--ink-primary)]">Lớp liên kết</h2>
                  <SummaryObject obj={data.linked} />
                </section>
              )}
            </div>
          )}

          {/* Chi phí chung */}
          <section>
            <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink-primary)]">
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
              <EmptyState
                title="Chưa nhập chi phí chung nào cho tháng này"
                hint="Lợi nhuận thuần đang bằng lợi nhuận gộp. Nhập đủ chi phí của đúng tháng trước khi chốt."
              />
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
            <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink-primary)]">Chi tiết theo giáo viên</h2>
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
                      <TD align="right">{fmtMoney(numVal(r, ["tuitionDue", "tuitionGross"]))}</TD>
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
            <h2 className="mb-3 text-[15px] font-semibold text-[var(--ink-primary)]">Chi tiết theo lớp</h2>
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

function SummaryObject({ obj }: { obj: Record<string, unknown> }) {
  const entries = Object.entries(obj);
  if (entries.length === 0) return <EmptyState title="Chưa có dữ liệu." />;
  return (
    <dl className="text-[13.5px] leading-[1.45]">
      {entries.map(([k, v]) => (
        <div
          key={k}
          className="flex justify-between gap-2 border-b border-[var(--border-subtle)] py-2 last:border-b-0"
        >
          <dt className="text-[var(--ink-secondary)]">{k}</dt>
          <dd className="font-medium tabular-nums text-[var(--ink-primary)]">
            {typeof v === "number" ? fmtMoney(v) : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
