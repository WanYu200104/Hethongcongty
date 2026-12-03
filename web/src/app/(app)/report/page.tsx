"use client";

import { useCallback, useEffect, useState } from "react";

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Báo cáo tháng</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Tổng quan doanh thu, lợi nhuận và chi phí chung theo tháng.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="rp-month">Tháng</label>
            <input
              id="rp-month"
              type="month"
              className="input"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </div>
          <button type="button" className="btn-primary" disabled={!data} onClick={exportCsv}>
            Xuất Excel (CSV)
          </button>
        </div>
      </div>

      {/* Cảnh báo cơ sở tính — H4 */}
      <div className="card border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
        <p className="font-semibold">Lưu ý về cơ sở tính</p>
        <p>
          Báo cáo trên web này tính theo <strong>HỌC PHÍ PHẢI THU</strong> (tổng học
          phí các lớp phải đóng trong tháng, kể cả phần chưa thu). Báo cáo Word tháng
          đã chốt tính theo <strong>tiền đã thu thật</strong> — vì vậy hai báo cáo
          cùng một tháng sẽ cho con số khác nhau, đó là khác biệt về cơ sở tính chứ
          không phải sai sót. Chi phí chung phải nhập đúng tháng — kiểm tra lại trước
          khi chốt số.
        </p>
      </div>

      {error && (
        <div className="card border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="card border-green-300 bg-green-50 p-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300">
          {msg}
        </div>
      )}

      {loading && <p className="text-sm text-stone-500">Đang tải…</p>}

      {!loading && data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <span className="label">Doanh thu (phải thu)</span>
              <p className="text-xl font-bold">{fmtMoney(data.grossRevenue)}</p>
              <p className="text-xs text-stone-500">Học phí phải thu trong tháng.</p>
            </div>
            <div className="card p-4">
              <span className="label">Lợi nhuận gộp</span>
              <p className="text-xl font-bold">{fmtMoney(data.grossProfit)}</p>
              <p className="text-xs text-stone-500">Doanh thu − lương GV/TA − tiền phòng tự mở.</p>
            </div>
            <div className="card p-4">
              <span className="label">Chi phí chung</span>
              <p className="text-xl font-bold">{fmtMoney(data.commonCosts)}</p>
              <p className="text-xs text-stone-500">Tổng các khoản chi phí chung của tháng.</p>
            </div>
            <div className="card p-4">
              <span className="label">Lợi nhuận thuần</span>
              <p className="text-xl font-bold">{fmtMoney(data.netProfit)}</p>
              <p className="text-xs text-stone-500">Lợi nhuận gộp − chi phí chung.</p>
            </div>
          </div>

          {(data.selfOpened || data.linked) && (
            <div className="grid gap-4 md:grid-cols-2">
              {data.selfOpened && (
                <div className="card p-4">
                  <h2 className="mb-2 font-semibold">Lớp tự mở</h2>
                  <SummaryObject obj={data.selfOpened} />
                </div>
              )}
              {data.linked && (
                <div className="card p-4">
                  <h2 className="mb-2 font-semibold">Lớp liên kết</h2>
                  <SummaryObject obj={data.linked} />
                </div>
              )}
            </div>
          )}

          {/* Chi phí chung */}
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Chi phí chung tháng {month}</h2>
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
              <p className="text-sm text-stone-500">
                Chưa nhập chi phí chung nào cho tháng này — lợi nhuận thuần đang bằng
                lợi nhuận gộp. Nhập đủ chi phí của đúng tháng trước khi chốt.
              </p>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="th">Tên chi phí</th>
                    <th className="th text-right">Số tiền</th>
                    <th className="th">Ghi chú</th>
                    <th className="th"></th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="td font-medium">{e.name}</td>
                      <td className="td text-right">{fmtMoney(e.amount)}</td>
                      <td className="td">{e.note ?? ""}</td>
                      <td className="td text-right">
                        <div className="flex justify-end gap-2">
                          <button type="button" className="btn-ghost" onClick={() => startEdit(e)}>Sửa</button>
                          <button type="button" className="btn-ghost" disabled={busy} onClick={() => deleteExpense(e.id)}>Xóa</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="td">Tổng chi phí chung</td>
                    <td className="td text-right">{fmtMoney(data.commonCosts)}</td>
                    <td className="td" colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {/* Chi tiết theo giáo viên */}
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Chi tiết theo giáo viên</h2>
            {byTeacher.length === 0 ? (
              <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="th">Giáo viên</th>
                      <th className="th text-right">Học phí phải thu</th>
                      <th className="th text-right">Phí quản lý</th>
                      <th className="th text-right">Lương GV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byTeacher.map((r, i) => (
                      <tr key={i}>
                        <td className="td font-medium">{cellVal(r, ["staffName", "teacherName", "name"])}</td>
                        <td className="td text-right">{fmtMoney(numVal(r, ["tuitionDue", "tuitionGross"]))}</td>
                        <td className="td text-right">{fmtMoney(numVal(r, ["mgmtFee"]))}</td>
                        <td className="td text-right">{fmtMoney(numVal(r, ["teacherSalary", "salary"]))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Chi tiết theo lớp */}
          <div className="card p-4">
            <h2 className="mb-3 font-semibold">Chi tiết theo lớp</h2>
            {byClass.length === 0 ? (
              <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className="th">Lớp</th>
                      <th className="th text-right">Học phí phải thu</th>
                      <th className="th text-right">Số buổi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byClass.map((r, i) => (
                      <tr key={i}>
                        <td className="td font-medium">{cellVal(r, ["className", "name"])}</td>
                        <td className="td text-right">{fmtMoney(numVal(r, ["tuitionDue", "tuitionGross"]))}</td>
                        <td className="td text-right">{numVal(r, ["sessions", "count"]) ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SummaryObject({ obj }: { obj: Record<string, unknown> }) {
  const entries = Object.entries(obj);
  if (entries.length === 0) return <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>;
  return (
    <dl className="space-y-1 text-sm">
      {entries.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-2">
          <dt className="text-stone-500 dark:text-stone-400">{k}</dt>
          <dd className="font-medium">{typeof v === "number" ? fmtMoney(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
