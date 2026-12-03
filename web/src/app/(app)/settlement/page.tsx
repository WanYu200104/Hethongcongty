"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DataTable,
  FilterBar,
  formatVND,
  InfoTip,
  LedgerMetricStrip,
  PageHeader,
  StatusDot,
  TableSkeleton,
  THead,
  TH,
  TR,
  TD,
  VietnameseMonthPicker,
  type MonthValue,
} from "@/components/primitives";
import { EmptyState, Select } from "@/components/ui";

export const dynamic = "force-dynamic";

function fmtMoney(n: number | null | undefined): string {
  return formatVND(n);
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

function parseMonth(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}

function monthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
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
    <div className="space-y-6">
      <PageHeader
        title="Đối soát lớp liên kết theo tháng"
        info={
          <InfoTip>
            Công thức: học phí gộp − phí quản lý − tiền phòng (đã gồm VAT 10%) − lương
            giáo viên − lương trợ giảng = cần đóng / hoàn lại. Không có tạm ứng; số dư
            chuyển sang tháng sau.
          </InfoTip>
        }
      />

      <FilterBar>
        <div className="w-64 min-w-0">
          <Select
            value={staffId}
            placeholder="— Chọn giáo viên —"
            ariaLabel="Giáo viên"
            options={staff.map((s) => ({
              value: s.id,
              label:
                `${s.name}` +
                (s.role ? ` (${s.role})` : "") +
                (typeof s.mgmtFeePercent === "number" ? ` — phí ${s.mgmtFeePercent}%` : ""),
            }))}
            onChange={(v) => setStaffId(v === "" ? "" : Number(v))}
          />
        </div>
        <VietnameseMonthPicker value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
      </FilterBar>

      {error && (
        <p role="alert" className="text-[15px] text-[var(--danger)]">
          {error}
        </p>
      )}

      {loading && (
        <TableSkeleton
          columns={[
            { width: "w-1/4" },
            { width: "w-1/12" },
            { width: "w-1/6" },
            { width: "w-1/6" },
            { width: "w-1/6" },
            { width: "w-1/6" },
          ]}
        />
      )}

      {!loading && data && (
        <>
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
              {data.staffName || selectedStaff?.name} — Tháng {data.month}
            </h2>
            {isSelfOpened && (
              <p className="mt-1 text-[15px] leading-[1.45] text-[var(--ink-secondary)]">
                Lớp tự mở: trung tâm thu toàn bộ học phí và trả lương giáo viên.
                Bảng dưới hiển thị lương giáo viên mà trung tâm trả (không phải đối
                soát thu tiền giáo viên).
              </p>
            )}
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="Giáo viên này không có lớp nào cần đối soát trong tháng này."
              hint="Lớp tự mở vẫn phải hiển thị lương nếu có buổi dạy — nếu bảng trống, kiểm tra lại dữ liệu buổi dạy của tháng."
            />
          ) : (
            <>
              <div className="card overflow-hidden">
                <DataTable>
                <THead>
                  <TR>
                    <TH>Lớp</TH>
                    <TH align="right">Buổi</TH>
                    <TH align="right">Học phí gộp</TH>
                    <TH align="right">Phí quản lý</TH>
                    <TH align="right">Tiền phòng (gồm VAT 10%)</TH>
                    <TH align="right">Lương GV / trợ giảng</TH>
                    <TH align="right">Cần đóng / hoàn lại</TH>
                  </TR>
                </THead>
                <tbody>
                  {rows.map((r) => (
                    <TR key={r.classId}>
                      <TD>
                        <span className="font-medium">{r.className}</span>
                        <span className="block text-[13px] text-[var(--ink-muted)]">{r.type}</span>
                      </TD>
                      <TD align="right">{r.sessions}</TD>
                      <TD align="right">{fmtMoney(r.tuitionGross)}</TD>
                      <TD align="right">
                        {fmtMoney(r.mgmtFee)}
                        {typeof selectedStaff?.mgmtFeePercent === "number" && (
                          <span className="block text-[13px] text-[var(--ink-muted)]">
                            Phí {selectedStaff.mgmtFeePercent}%
                          </span>
                        )}
                      </TD>
                      <TD align="right">{fmtMoney(r.roomCost)}</TD>
                      <TD align="right">
                        {fmtMoney(r.teacherSalary)}
                        <span className="block text-[13px] text-[var(--ink-muted)]">
                          Trợ giảng {fmtMoney(r.taSalary)}
                        </span>
                      </TD>
                      <TD align="right">
                        <span
                          className={`font-semibold ${
                            r.amountDue !== 0
                              ? "text-[var(--danger)]"
                              : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {fmtMoney(r.amountDue)}
                        </span>
                        <span className="mt-0.5 flex items-center justify-end gap-1.5 text-[13px] text-[var(--ink-secondary)]">
                          {r.amountDue > 0 ? (
                            <>
                              <StatusDot tone="warning" /> Cần đóng
                            </>
                          ) : r.amountDue < 0 ? (
                            <>
                              <StatusDot tone="neutral" /> Hoàn lại
                            </>
                          ) : (
                            <>
                              <StatusDot tone="positive" /> Khớp
                            </>
                          )}
                        </span>
                      </TD>
                    </TR>
                  ))}
                  <TR className="font-semibold">
                    <TD>Tổng cộng</TD>
                    <TD align="right">
                      {rows.reduce((a, r) => a + (r.sessions || 0), 0)}
                    </TD>
                    <TD align="right">{fmtMoney(totals.tuitionGross)}</TD>
                    <TD align="right">{fmtMoney(totals.mgmtFee)}</TD>
                    <TD align="right">{fmtMoney(totals.roomCost)}</TD>
                    <TD align="right">{fmtMoney(totals.teacherSalary + totals.taSalary)}</TD>
                    <TD align="right">{fmtMoney(totals.amountDue)}</TD>
                  </TR>
                </tbody>
              </DataTable>
              </div>
              <p className="mt-3 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                Lương tính cho mọi vai trò dạy: giáo viên chính, giáo viên phụ và
                lớp tự mở. Phí quản lý 10% hoặc 12,5% theo giáo viên.
              </p>
            </>
          )}

          <div className="card p-6">
          <LedgerMetricStrip
            items={[
              { label: "Số dư tháng trước", value: fmtMoney(data.previousBalance), sub: "= số dư cuối của tháng trước." },
              { label: "Cần đóng / hoàn lại tháng này", value: fmtMoney(totals.amountDue), sub: "Số âm nghĩa là trung tâm hoàn lại cho giáo viên." },
              { label: "Số dư cuối chuyển tháng sau", value: fmtMoney(data.finalDue), sub: "= số dư tháng trước + cần đóng tháng này." },
            ]}
          />
          </div>

          <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            Ghi chú: không tạm ứng cho giáo viên; số dư (dương hoặc âm) chuyển sang
            tháng sau. Tiền phòng trong đối soát đã gồm VAT 10%.
          </p>
        </>
      )}
    </div>
  );
}
