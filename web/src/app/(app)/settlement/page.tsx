"use client";

import { useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { formatVND, VND } from "@/components/ui/format";
import GlassMonthStepper, { type MonthValue } from "@/components/ui/GlassMonthStepper";
import SoftKpiGrid from "@/components/ui/SoftKpiGrid";
import SoftKpiSkeleton from "@/components/ui/SoftKpiSkeleton";
import StatusBubble from "@/components/ui/StatusBubble";
import { TopBarActions } from "@/components/TopBarActions";
import {
  DataTable,
  InfoTip,
  PageHeader,
  THead,
  TH,
  TR,
  TD,
} from "@/components/primitives";
import { EmptyState, Select, apiFetch } from "@/components/ui";

export const dynamic = "force-dynamic";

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
  const [staffId, setStaffId] = useState<number | "">("");

  const staffQuery = useQuery({
    queryKey: ["staff"],
    queryFn: () => apiFetch<StaffItem[]>("/api/staff"),
    placeholderData: keepPreviousData,
  });
  const staff = staffQuery.data ?? [];
  // Mặc định chọn giáo viên đầu tiên (ưu tiên vai trò Giáo viên).
  const firstStaff = staff.find((s) => s.role === "Giáo viên") ?? staff[0];
  const fallbackId: number | "" = firstStaff ? firstStaff.id : "";
  const effectiveStaffId: number | "" = staffId === "" ? fallbackId : staffId;

  const {
    data,
    isPending,
    error: queryError,
  } = useQuery({
    queryKey: ["settlement", effectiveStaffId, month],
    queryFn: () =>
      apiFetch<SettlementData>(`/api/settlement?staffId=${effectiveStaffId}&month=${month}`),
    enabled: effectiveStaffId !== "",
    placeholderData: keepPreviousData,
  });
  const loading = !data && (staffQuery.isPending || isPending);
  const shownError =
    (staffQuery.error instanceof Error ? staffQuery.error.message : "") ||
    (queryError instanceof Error ? queryError.message : "");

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
  const selectedStaff = staff.find((s) => s.id === effectiveStaffId);
  const isSelfOpened = rows.length > 0 && rows.every((r) => r.type === "Tự mở");

  return (
    <div className="space-y-6">
      <TopBarActions>
        <GlassMonthStepper value={parseMonth(month)} onChange={(v) => setMonth(monthStr(v))} />
      </TopBarActions>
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

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64 min-w-0">
          <Select
            value={effectiveStaffId}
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
      </div>

      {shownError && (
        <p role="alert" className="text-[15px] text-[var(--danger)]">
          {shownError}
        </p>
      )}

      {loading && <SoftKpiSkeleton />}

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
              <div className="soft-panel overflow-hidden rounded-[22px]">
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
                      <TD align="right">{formatVND(r.tuitionGross)}</TD>
                      <TD align="right">
                        {formatVND(r.mgmtFee)}
                        {typeof selectedStaff?.mgmtFeePercent === "number" && (
                          <span className="tnum block text-[13px] text-[var(--ink-muted)]">
                            Phí {selectedStaff.mgmtFeePercent}%
                          </span>
                        )}
                      </TD>
                      <TD align="right">{formatVND(r.roomCost)}</TD>
                      <TD align="right">
                        {formatVND(r.teacherSalary)}
                        <span className="tnum block text-[13px] text-[var(--ink-muted)]">
                          Trợ giảng {formatVND(r.taSalary)}
                        </span>
                      </TD>
                      <TD align="right">
                        <span
                          className={`tnum font-semibold ${
                            r.amountDue !== 0
                              ? "text-[var(--danger)]"
                              : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {formatVND(r.amountDue)}
                        </span>
                        <span className="mt-1.5 flex justify-end">
                          {r.amountDue > 0 ? (
                            <StatusBubble tone="amber">Cần đóng</StatusBubble>
                          ) : r.amountDue < 0 ? (
                            <StatusBubble tone="blue">Hoàn lại</StatusBubble>
                          ) : (
                            <StatusBubble tone="green">Khớp</StatusBubble>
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
                    <TD align="right">{formatVND(totals.tuitionGross)}</TD>
                    <TD align="right">{formatVND(totals.mgmtFee)}</TD>
                    <TD align="right">{formatVND(totals.roomCost)}</TD>
                    <TD align="right">{formatVND(totals.teacherSalary + totals.taSalary)}</TD>
                    <TD align="right">{formatVND(totals.amountDue)}</TD>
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

          <SoftKpiGrid
            items={[
              {
                label: "Số dư tháng trước",
                value: <VND value={data.previousBalance} />,
                sub: "Số dư cuối của tháng trước.",
              },
              {
                label: "Cần đóng / hoàn lại tháng này",
                value: <VND value={totals.amountDue} />,
                sub: "Số âm nghĩa là trung tâm hoàn lại cho giáo viên.",
              },
              {
                label: "Số dư cuối chuyển tháng sau",
                value: <VND value={data.finalDue} />,
                sub: "Số dư tháng trước + cần đóng tháng này.",
              },
            ]}
          />

          <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            Ghi chú: không tạm ứng cho giáo viên; số dư (dương hoặc âm) chuyển sang
            tháng sau. Tiền phòng trong đối soát đã gồm VAT 10%.
          </p>
        </>
      )}
    </div>
  );
}
