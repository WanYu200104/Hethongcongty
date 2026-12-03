"use client";

import { useEffect, useMemo, useState } from "react";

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

export default function TuitionPage() {
  const [month, setMonth] = useState(curMonth());
  const [stats, setStats] = useState<Stats | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [classes, setClasses] = useState<Klass[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [classFilter, setClassFilter] = useState<string[]>([]);
  const [methodFilter, setMethodFilter] = useState<string[]>([]);
  const [q, setQ] = useState("");

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState("");

  const [editPayId, setEditPayId] = useState<number | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editMethod, setEditMethod] = useState<string>("Tiền mặt");
  const [editNote, setEditNote] = useState("");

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

  const classNames = useMemo(() => {
    const s = new Set<string>();
    (stats?.rows || []).forEach((r) => r.className && s.add(r.className));
    return [...s].sort((a, b) => a.localeCompare(b, "vi"));
  }, [stats]);

  const filteredRows = useMemo(() => {
    return (stats?.rows || []).filter((r) => {
      if (classFilter.length && !classFilter.includes(r.className)) return false;
      if (q && !`${r.studentName} ${r.code}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (methodFilter.length) {
        // Lọc theo hình thức: giữ dòng có khoản đóng bằng ít nhất một hình thức đã chọn
        const methods = r.methods || {};
        const has = methodFilter.some((m) => (methods[m] ?? 0) > 0);
        // Dòng chưa đóng gì mà lọc hình thức thì loại; nếu backend trả cột methods riêng thì dùng nó
        if (!has) return false;
      }
      return true;
    });
  }, [stats, classFilter, methodFilter, q]);

  const filteredTotals = useMemo(() => ({
    due: filteredRows.reduce((a, r) => a + (r.due || 0), 0),
    paid: filteredRows.reduce((a, r) => a + (r.paid || 0), 0),
    debt: filteredRows.reduce((a, r) => a + (r.debt || 0), 0),
    count: filteredRows.length,
  }), [filteredRows]);

  function toggle(list: string[], v: string, set: (x: string[]) => void) {
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  }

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Thống kê học phí</h1>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => setBulkOpen((v) => !v)}>Thêm học phí hàng loạt</button>
          <button className="btn-ghost" onClick={exportCsv} disabled={!stats}>Xuất CSV</button>
        </div>
      </div>
      <p className="text-sm text-stone-500">
        Một trang thống kê duy nhất — mọi con số lấy từ cùng một nguồn (Thống kê học phí) và tự cập nhật ngay sau khi thêm/sửa/xóa khoản đóng.
        Tiền đóng phân bổ FIFO vào tháng nợ cũ nhất trước.
      </p>

      {err && <p className="text-sm text-red-600">{err}</p>}
      {msg && <p className="text-sm text-green-700 dark:text-green-400">{msg}</p>}

      {bulkOpen && (
        <form onSubmit={submitBulk} className="card space-y-3 p-4">
          <h3 className="font-semibold">Thêm học phí hàng loạt</h3>
          <p className="text-xs text-stone-500">Mỗi dòng một khoản, đúng dạng: <code>Họ tên; Tên lớp; Số tiền; Hình thức; Ghi chú</code> — Hình thức chỉ: Tiền mặt / Chuyển khoản / Thầy/Cô. Ngày đóng mặc định hôm nay ({todayStr()}).</p>
          <textarea className="input min-h-[120px] font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1500000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
          <button className="btn-primary">Thêm hàng loạt</button>
          {bulkResult && <p className="text-sm text-green-700 dark:text-green-400">{bulkResult}</p>}
        </form>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Tháng</label>
          <input className="input w-36" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
        <div>
          <label className="label">Tìm học sinh</label>
          <input className="input w-52" placeholder="Tên / mã HS…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label className="label">Lọc lớp (chọn nhiều)</label>
          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-lg border border-brand-300 p-2 dark:border-brand-700">
            {classNames.map((c) => (
              <button key={c} type="button" onClick={() => toggle(classFilter, c, setClassFilter)}
                className={`rounded-full px-2 py-0.5 text-xs ${classFilter.includes(c) ? "bg-brand-700 text-white" : "bg-brand-100 text-brand-800 dark:bg-brand-800 dark:text-brand-100"}`}>
                {c}
              </button>
            ))}
            {classNames.length === 0 && <span className="text-xs text-stone-400">Chưa có dữ liệu</span>}
          </div>
        </div>
        <div>
          <label className="label">Lọc hình thức (chọn nhiều)</label>
          <div className="flex flex-wrap gap-1">
            {METHODS.map((m) => (
              <button key={m} type="button" onClick={() => toggle(methodFilter, m, setMethodFilter)}
                className={`rounded-full px-2 py-0.5 text-xs ${methodFilter.includes(m) ? "bg-brand-700 text-white" : "bg-brand-100 text-brand-800 dark:bg-brand-800 dark:text-brand-100"}`}>
                {m}
              </button>
            ))}
          </div>
        </div>
        {(classFilter.length > 0 || methodFilter.length > 0 || q) && (
          <button className="btn-ghost px-3 py-1 text-sm" onClick={() => { setClassFilter([]); setMethodFilter([]); setQ(""); }}>Xóa lọc</button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-stone-500">Đang tải…</p>
      ) : !stats ? (
        <p className="text-sm text-red-600">{err || "Không có dữ liệu."}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4"><p className="label">Tổng đã thu tháng {stats.month}</p><p className="text-lg font-bold">{fmt(stats.totalAmount)}</p><p className="text-xs text-stone-500">{stats.totalCount} khoản đóng</p></div>
            <div className="card p-4"><p className="label">Phải đóng (đang lọc)</p><p className="text-lg font-bold">{fmt(filteredTotals.due)}</p></div>
            <div className="card p-4"><p className="label">Đã đóng (đang lọc)</p><p className="text-lg font-bold">{fmt(filteredTotals.paid)}</p></div>
            <div className="card p-4"><p className="label">Còn nợ (đang lọc)</p><p className={`text-lg font-bold ${filteredTotals.debt > 0 ? "text-red-600" : ""}`}>{fmt(filteredTotals.debt)}</p><p className="text-xs text-stone-500">{filteredTotals.count} học sinh/lớp</p></div>
          </div>

          <div className="card flex flex-wrap gap-4 p-4">
            {(stats.byMethod || []).map((m) => (
              <div key={m.method} className="text-sm">
                <span className="text-stone-500">{m.method}: </span>
                <strong>{fmt(m.amount)}</strong> <span className="text-stone-500">({m.count} khoản)</span>
              </div>
            ))}
            {(stats.byMethod || []).length === 0 && <p className="text-sm text-stone-500">Chưa có khoản đóng nào trong tháng.</p>}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr>
                  <th className="th">Tháng</th><th className="th">Mã HS</th><th className="th">Học sinh</th><th className="th">Lớp</th>
                  <th className="th text-right">Phải đóng</th><th className="th text-right">Đã đóng</th><th className="th text-right">Còn nợ</th>
                  {METHODS.map((m) => <th key={m} className="th text-right">{m}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr key={`${r.studentId}-${r.className}`} className="hover:bg-brand-50 dark:hover:bg-brand-800/40">
                    <td className="td">{stats.month}</td>
                    <td className="td">{r.code}</td>
                    <td className="td font-medium">{r.studentName}</td>
                    <td className="td">{r.className}</td>
                    <td className="td text-right">{fmt(r.due)}</td>
                    <td className="td text-right">{fmt(r.paid)}</td>
                    <td className={`td text-right font-medium ${r.debt > 0 ? "text-red-600" : ""}`}>{fmt(r.debt)}</td>
                    {METHODS.map((m) => <td key={m} className="td text-right">{r.methods && r.methods[m] ? fmt(r.methods[m]) : "—"}</td>)}
                  </tr>
                ))}
                {filteredRows.length === 0 && <tr><td className="td text-center text-stone-500" colSpan={10}>Không có dòng nào khớp bộ lọc.</td></tr>}
              </tbody>
            </table>
          </div>

          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Khoản đóng trong tháng {stats.month} (sửa/xóa được)</h3>
            {payments.length === 0 ? (
              <p className="text-sm text-stone-500">Chưa có khoản đóng nào trong tháng.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse">
                  <thead><tr><th className="th">Ngày</th><th className="th">Học sinh</th><th className="th">Lớp</th><th className="th text-right">Số tiền</th><th className="th">Hình thức</th><th className="th">Ghi chú</th><th className="th"></th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="td">{p.date}</td>
                        <td className="td">{p.studentName || "—"}</td>
                        <td className="td">{p.className}</td>
                        <td className="td text-right">
                          {editPayId === p.id ? (
                            <input className="input w-32 text-right" type="number" min={1} value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
                          ) : fmt(p.amount)}
                        </td>
                        <td className="td">
                          {editPayId === p.id ? (
                            <select className="input w-36" value={editMethod} onChange={(e) => setEditMethod(e.target.value)}>
                              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          ) : p.method}
                        </td>
                        <td className="td">
                          {editPayId === p.id ? (
                            <span className="flex gap-2">
                              <input className="input w-32" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                              <input className="input w-40" value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Ghi chú" />
                            </span>
                          ) : (p.note || "—")}
                        </td>
                        <td className="td whitespace-nowrap">
                          {editPayId === p.id ? (
                            <>
                              <button className="mr-2 text-brand-700 underline dark:text-brand-300" onClick={saveEditPayment}>Lưu</button>
                              <button className="text-stone-500 underline" onClick={() => setEditPayId(null)}>Hủy</button>
                            </>
                          ) : (
                            <>
                              <button className="mr-2 text-brand-700 underline dark:text-brand-300" onClick={() => { setEditPayId(p.id); setEditAmount(String(p.amount)); setEditDate(p.date); setEditMethod(p.method); setEditNote(p.note || ""); }}>Sửa</button>
                              <button className="text-red-600 underline" onClick={() => deletePayment(p.id)}>Xóa</button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-xs text-stone-500">Sửa/xóa khoản đóng sẽ tự tải lại thống kê phía trên. Lớp của khoản đóng lấy theo ghi danh; đổi lớp của khoản đóng thực hiện ở hồ sơ học sinh.</p>
          </section>
          <p className="text-xs text-stone-500">Nguồn dữ liệu: GET /api/payment-stats?month={month} — xuất CSV từ dữ liệu đã tải (client-side), đúng các dòng đang lọc.</p>
        </>
      )}
    </div>
  );
}
