"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export const dynamic = "force-dynamic";

function fmtMoney(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "0đ";
  return `${Math.round(n).toLocaleString("vi-VN")}đ`;
}

interface StaffItem {
  id: number;
  name: string;
  role?: string;
  mgmtFeePercent?: number;
}

interface SettlementRow {
  classId: number;
  className: string;
  type: string;
  sessions: number;
  tuitionGross: number;
  mgmtFee: number;
  roomCost: number;
  teacherSalary: number;
  taSalary: number;
  amountDue: number;
}

interface SettlementData {
  staffId: number;
  staffName: string;
  month: string;
  rows: SettlementRow[];
  totals?: Record<string, number>;
  previousBalance: number;
  finalDue: number;
}

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function SettlementPage() {
  const [month, setMonth] = useState(currentMonth());
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [staffId, setStaffId] = useState<number | "">("");
  const [data, setData] = useState<SettlementData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/staff", { credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        if (j.ok && Array.isArray(j.data)) {
          const list: StaffItem[] = j.data;
          setStaff(list);
          // Mặc định chọn giáo viên đầu tiên (ưu tiên vai trò Giáo viên).
          const first = list.find((s) => s.role === "Giáo viên") ?? list[0];
          if (first) setStaffId(first.id);
        }
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async (sid: number, m: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/settlement?staffId=${sid}&month=${m}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || "Không tải được đối soát");
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được đối soát");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (staffId !== "") load(Number(staffId), month);
  }, [staffId, month, load]);

  const rows = data?.rows ?? [];
  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          tuitionGross: acc.tuitionGross + (r.tuitionGross || 0),
          mgmtFee: acc.mgmtFee + (r.mgmtFee || 0),
          roomCost: acc.roomCost + (r.roomCost || 0),
          teacherSalary: acc.teacherSalary + (r.teacherSalary || 0),
          taSalary: acc.taSalary + (r.taSalary || 0),
          amountDue: acc.amountDue + (r.amountDue || 0),
        }),
        { tuitionGross: 0, mgmtFee: 0, roomCost: 0, teacherSalary: 0, taSalary: 0, amountDue: 0 },
      ),
    [rows],
  );
  const selectedStaff = staff.find((s) => s.id === staffId);
  const isSelfOpened = rows.length > 0 && rows.every((r) => r.type === "Tự mở");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Đối soát lớp liên kết theo tháng</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Công thức: học phí gộp − phí quản lý − tiền phòng (đã gồm VAT 10%) −
            lương giáo viên − lương trợ giảng = cần đóng / hoàn lại. Không có tạm
            ứng; số dư chuyển sang tháng sau.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label" htmlFor="st-staff">Giáo viên</label>
            <select
              id="st-staff"
              className="input"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value === "" ? "" : Number(e.target.value))}
            >
              <option value="">— Chọn giáo viên —</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.role ? ` (${s.role})` : ""}
                  {typeof s.mgmtFeePercent === "number" ? ` — phí ${s.mgmtFeePercent}%` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="st-month">Tháng</label>
            <input
              id="st-month"
              type="month"
              className="input"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="card border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      {loading && <p className="text-sm text-stone-500">Đang tải…</p>}

      {!loading && data && (
        <>
          <div className="card p-4">
            <h2 className="font-semibold">
              {data.staffName || selectedStaff?.name} — Tháng {data.month}
            </h2>
            {isSelfOpened && (
              <p className="mt-1 rounded-lg bg-brand-50 p-2 text-sm text-brand-800 dark:bg-brand-900 dark:text-brand-100">
                Lớp tự mở: trung tâm thu toàn bộ học phí và trả lương giáo viên.
                Bảng dưới hiển thị lương giáo viên mà trung tâm trả (không phải đối
                soát thu tiền giáo viên).
              </p>
            )}
          </div>

          {rows.length === 0 ? (
            <div className="card p-4">
              <p className="text-sm text-stone-500">
                Giáo viên này không có lớp nào cần đối soát trong tháng này. (Lớp tự
                mở vẫn phải hiển thị lương nếu có buổi dạy — nếu bảng trống, kiểm tra
                lại dữ liệu buổi dạy của tháng.)
              </p>
            </div>
          ) : (
            <div className="card overflow-x-auto p-4">
              <table className="w-full min-w-[860px] border-collapse">
                <thead>
                  <tr>
                    <th className="th">Lớp</th>
                    <th className="th">Loại hình</th>
                    <th className="th text-right">Buổi</th>
                    <th className="th text-right">Học phí gộp</th>
                    <th className="th text-right">Phí quản lý</th>
                    <th className="th text-right">Tiền phòng (gồm VAT 10%)</th>
                    <th className="th text-right">Lương GV</th>
                    <th className="th text-right">Lương trợ giảng</th>
                    <th className="th text-right">Cần đóng / hoàn lại</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.classId}>
                      <td className="td font-medium">{r.className}</td>
                      <td className="td">{r.type}</td>
                      <td className="td text-right">{r.sessions}</td>
                      <td className="td text-right">{fmtMoney(r.tuitionGross)}</td>
                      <td className="td text-right">{fmtMoney(r.mgmtFee)}</td>
                      <td className="td text-right">{fmtMoney(r.roomCost)}</td>
                      <td className="td text-right">{fmtMoney(r.teacherSalary)}</td>
                      <td className="td text-right">{fmtMoney(r.taSalary)}</td>
                      <td className="td text-right font-semibold">
                        {fmtMoney(r.amountDue)}
                        {r.amountDue < 0 ? " (hoàn lại)" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="td" colSpan={3}>Tổng cộng</td>
                    <td className="td text-right">{fmtMoney(totals.tuitionGross)}</td>
                    <td className="td text-right">{fmtMoney(totals.mgmtFee)}</td>
                    <td className="td text-right">{fmtMoney(totals.roomCost)}</td>
                    <td className="td text-right">{fmtMoney(totals.teacherSalary)}</td>
                    <td className="td text-right">{fmtMoney(totals.taSalary)}</td>
                    <td className="td text-right">{fmtMoney(totals.amountDue)}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="mt-2 text-xs text-stone-500">
                Lương tính cho mọi vai trò dạy: giáo viên chính, giáo viên phụ và
                lớp tự mở. Phí quản lý 10% hoặc 12,5% theo giáo viên.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card p-4">
              <span className="label">Số dư tháng trước</span>
              <p className="text-lg font-bold">{fmtMoney(data.previousBalance)}</p>
              <p className="text-xs text-stone-500">
                = số dư cuối (finalDue) của tháng trước.
              </p>
            </div>
            <div className="card p-4">
              <span className="label">Cần đóng / hoàn lại tháng này</span>
              <p className="text-lg font-bold">{fmtMoney(totals.amountDue)}</p>
              <p className="text-xs text-stone-500">
                Số âm nghĩa là trung tâm hoàn lại cho giáo viên.
              </p>
            </div>
            <div className="card p-4">
              <span className="label">Số dư cuối chuyển tháng sau</span>
              <p className="text-lg font-bold">{fmtMoney(data.finalDue)}</p>
              <p className="text-xs text-stone-500">
                = số dư tháng trước + cần đóng tháng này.
              </p>
            </div>
          </div>

          <p className="text-xs text-stone-500">
            Ghi chú: không tạm ứng cho giáo viên; số dư (dương hoặc âm) chuyển sang
            tháng sau. Tiền phòng trong đối soát đã gồm VAT 10%.
          </p>
        </>
      )}
    </div>
  );
}
