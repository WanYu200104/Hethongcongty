"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EmptyState, apiFetch } from "@/components/ui";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";
import {
  DataTable,
  TableSkeleton,
  THead,
  TR,
  TH,
  TD,
} from "@/components/primitives";
import { TopBarActions } from "@/components/TopBarActions";
import GlassSearchBubble from "@/components/ui/GlassSearchBubble";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import { KpiCard } from "@/components/ui/SoftKpiGrid";
import { formatVNDNumber, VND } from "@/components/ui/format";

export const dynamic = "force-dynamic";

/* Hình thức đóng — thứ tự như hệ gốc. */
const METHODS = ["Chuyển khoản", "Thầy/Cô", "Tiền mặt"] as const;

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* Ngày đóng hiển thị kiểu hệ gốc: 05/11/2026. */
function fmtDateVN(s: string): string {
  if (!s) return "—";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

type PaymentRow = {
  id: number; studentId: number; studentName: string; classId: number; className: string;
  classType: string; studySchedule: string; teacherIds: number[]; teacherName: string;
  date: string; period: string; amount: number; method: string; note: string;
  month: number; year: number; quarter: number;
};
type PaymentsList = {
  rows: PaymentRow[];
  classes: { id: number; name: string }[];
  teachers: { id: number; name: string }[];
  methods: string[];
  totalAmount: number;
};
/* Tổng tiền đã thu toàn bộ (mọi tháng) — số liệu tổng thể như web gốc. */
type AllTimeTotals = {
  totalAmount: number; totalCount: number;
  byMethod: { method: string; count: number; amount: number }[];
};
type BulkCreated = { studentName: string; className: string; amount: number; paymentId: number };
type BulkFailed = { studentName: string; className: string; reason: string };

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

/* Chọn hình thức (chọn được nhiều), như hệ gốc. */
function MethodMultiSelect({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  const toggle = (m: string) =>
    onChange(selected.includes(m) ? selected.filter((x) => x !== m) : [...selected, m]);

  const summary =
    selected.length === 0
      ? "Tất cả"
      : selected.length === 1
        ? selected[0]
        : `Đã chọn ${selected.length} hình thức`;

  return (
    <div className="relative inline-block" ref={wrapRef}>
      <button
        type="button"
        aria-label="Chọn hình thức (chọn được nhiều)"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="glass-bubble flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
      >
        <span className="text-[var(--ink-muted)]">Hình thức:</span>
        <span className="font-semibold text-[var(--ink-primary)]">{summary}</span>
        <span aria-hidden="true" className={`text-[11px] transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
        {selected.length > 0 && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Xóa bộ lọc hình thức"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange([]);
              }
            }}
            className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-track)] text-[12px] leading-none text-[var(--ink-secondary)] hover:bg-[var(--surface-active)] hover:text-[var(--ink-primary)]"
          >
            ×
          </span>
        )}
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Danh sách hình thức"
          aria-multiselectable="true"
          className="glass-bubble-elevated absolute left-0 top-[calc(100%+8px)] z-50 min-w-[200px] rounded-[20px] p-1.5"
        >
          <button
            type="button"
            onClick={() => onChange([])}
            className="flex w-full items-center justify-between gap-2 rounded-full px-3.5 py-2 text-left text-[13.5px] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            <span>Tất cả hình thức</span>
            {selected.length === 0 && <span aria-hidden="true">✓</span>}
          </button>
          {options.map((m) => (
            <label
              key={m}
              className="flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-[13.5px] text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
            >
              <input
                type="checkbox"
                aria-label={`Lọc theo ${m}`}
                checked={selected.includes(m)}
                onChange={() => toggle(m)}
                className="h-4 w-4 shrink-0 accent-[var(--accent-soft-ink)]"
              />
              <span>{m}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TuitionPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [methods, setMethods] = useState<string[]>([]);
  const [teacherFilter, setTeacherFilter] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const searchWrapRef = useRef<HTMLDivElement>(null);

  /* Gõ tìm kiếm không gọi API từng phím — chờ 300ms mới lọc. */
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  const listParams = useMemo(() => {
    const p = new URLSearchParams();
    if (fromDate) p.set("from", fromDate);
    if (toDate) p.set("to", toDate);
    if (classFilter) p.set("classId", classFilter);
    methods.forEach((m) => p.append("method", m));
    if (teacherFilter) p.set("teacherId", teacherFilter);
    if (debouncedQ) p.set("q", debouncedQ);
    return p.toString();
  }, [fromDate, toDate, classFilter, methods, teacherFilter, debouncedQ]);

  /* Tổng toàn bộ (không theo tháng) — lấy từ /api/payments/totals. */
  const totalsQuery = useQuery({
    queryKey: ["tuition-alltime-totals"],
    queryFn: () => apiFetch<AllTimeTotals>("/api/payments/totals"),
    placeholderData: keepPreviousData,
  });
  const listQuery = useQuery({
    queryKey: ["tuition-payments", listParams],
    queryFn: () => apiFetch<PaymentsList>(`/api/payments${listParams ? `?${listParams}` : ""}`),
    placeholderData: keepPreviousData,
  });

  const totals = totalsQuery.data ?? null;
  const data = listQuery.data ?? null;
  const rows = data?.rows ?? [];
  const err = listQuery.isError
    ? (listQuery.error instanceof Error ? listQuery.error.message : "Không tải được dữ liệu đóng học phí")
    : "";

  const [formErr, setFormErr] = useState("");

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState(todayStr());
  const [bulkText, setBulkText] = useState("");
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [bulkResult, setBulkResult] = useState("");

  async function refreshTuition() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tuition-payments"] }),
      queryClient.invalidateQueries({ queryKey: ["tuition-alltime-totals"] }),
    ]);
  }

  const bulkMutation = useMutation({
    mutationFn: (lines: { studentName: string; className: string; amount: number; method: string; note: string; date: string }[]) =>
      apiFetch<{ created?: BulkCreated[]; errors?: BulkFailed[] }>("/api/payments/bulk", {
        method: "POST",
        body: JSON.stringify({ lines }),
      }),
    onSuccess: async (r) => {
      const created = Array.isArray(r.created) ? r.created : [];
      const failed = Array.isArray(r.errors) ? r.errors : [];
      setBulkResult(
        `Đã ghi ${created.length} khoản đóng.${failed.length > 0 ? ` ${failed.length} dòng chưa ghi được:` : ""}`,
      );
      setBulkErrors(
        failed.map((x) => `${x.studentName ? `${x.studentName} — ${x.className}: ` : ""}${x.reason}`),
      );
      setBulkText("");
      await refreshTuition();
    },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "Không thêm được hàng loạt"),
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

  /* Hình thức của tổng toàn bộ, theo thứ tự cố định của hệ gốc để các thẻ
     không đổi thứ tự khi số liệu đổi. */
  const methodByName = useMemo(
    () => new Map((totals?.byMethod ?? []).map((m) => [m.method, m])),
    [totals],
  );

  const filteredTotal = useMemo(() => rows.reduce((s, r) => s + r.amount, 0), [rows]);
  const anyFilterActive =
    fromDate !== "" || toDate !== "" || classFilter !== null || methods.length > 0 || teacherFilter !== null || q !== "";

  function clearFilters() {
    setFromDate("");
    setToDate("");
    setClassFilter(null);
    setMethods([]);
    setTeacherFilter(null);
    setQ("");
  }

  function exportCsv() {
    if (!data) return;
    const header = [
      "STT", "Tên học sinh", "Lớp", "Ngày học", "Giáo viên", "Ngày đóng", "Kỳ đóng",
      "Số tiền (đồng)", "Hình thức", "Loại hình", "Ghi chú", "Tháng", "Năm", "Quý",
    ];
    const esc = (v: string | number) => {
      const s = String(v);
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = data.rows.map((r, i) =>
      [
        i + 1, r.studentName, r.className, r.studySchedule, r.teacherName, fmtDateVN(r.date), r.period,
        r.amount, r.method, r.classType === "Tự mở" ? "Tự mở" : "Liên kết", r.note, r.month, r.year, r.quarter,
      ]
        .map(esc)
        .join(";"),
    );
    const csv = "\uFEFF" + [header.map(esc).join(";"), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "thong-ke-hoc-phi.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* Phân tích dòng nhập hàng loạt theo đúng cách hệ gốc làm: số tiền viết
     1200000 hay 1.200.000 đều được, hình thức không phân biệt hoa/thường,
     ghi chú là phần còn lại sau dấu ";" thứ tư. */
  function submitBulk(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(""); setBulkResult(""); setBulkErrors([]);
    const knownMethods = data?.methods ?? [...METHODS];
    const items: { studentName: string; className: string; amount: number; method: string; note: string; date: string }[] = [];
    const errors: string[] = [];
    bulkText.split("\n").forEach((raw, idx) => {
      const line = raw.trim();
      if (!line) return;
      const parts = line.split(";").map((x) => x.trim());
      const [studentName = "", className = "", amountRaw = "", methodRaw = "", ...rest] = parts;
      const note = rest.join("; ").trim();
      if (!studentName || !className) {
        errors.push(`Dòng ${idx + 1}: thiếu họ tên học sinh hoặc tên lớp.`);
        return;
      }
      if (!amountRaw || !/^[\d.,\s]+$/.test(amountRaw)) {
        errors.push(`Dòng ${idx + 1} (${studentName}): số tiền “${amountRaw || "trống"}” không hợp lệ.`);
        return;
      }
      const amount = Number(amountRaw.replace(/[.,\s]/g, ""));
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.push(`Dòng ${idx + 1} (${studentName}): số tiền phải lớn hơn 0.`);
        return;
      }
      if (!methodRaw) {
        errors.push(`Dòng ${idx + 1} (${studentName}): thiếu hình thức đóng (${knownMethods.join(", ")}).`);
        return;
      }
      const method = knownMethods.find((m) => m.toLowerCase() === methodRaw.toLowerCase()) ?? "";
      if (!method) {
        errors.push(`Dòng ${idx + 1} (${studentName}): hình thức “${methodRaw}” không hợp lệ (chỉ: ${knownMethods.join(", ")}).`);
        return;
      }
      items.push({ studentName, className, amount, method, note, date: bulkDate });
    });
    setBulkErrors(errors);
    if (items.length === 0) return;
    bulkMutation.mutate(items);
  }

  return (
    <div className="space-y-6">
      <TopBarActions>
        <button className="btn-ghost" onClick={exportCsv} disabled={!data || rows.length === 0}>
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

      {formErr && <p className="text-sm text-[var(--danger)]">{formErr}</p>}

      {bulkOpen && (
        <form onSubmit={submitBulk} className="soft-panel space-y-3 rounded-[22px] p-5">
          <h3 className="font-semibold text-[var(--ink-primary)]">Thêm học phí hàng loạt</h3>
          <p className="text-xs text-[var(--ink-muted)]">Mỗi dòng một khoản đóng, các trường cách nhau bằng dấu chấm phẩy: Họ tên học sinh; Tên lớp; Số tiền; Hình thức đóng ({(data?.methods ?? [...METHODS]).join(", ")}); Ghi chú (ghi chú có thể bỏ trống). Số tiền viết dạng 1200000 hoặc 1.200.000 đều được. Ngày đóng chung ở dưới áp dụng cho mọi dòng; dòng nào không khớp được học sinh trong lớp sẽ không được ghi và được báo lại kèm lý do.</p>
          <div className="max-w-xs">
            <label className="label">Ngày đóng chung</label>
            <VietnameseDatePicker value={bulkDate} onChange={setBulkDate} ariaLabel="Ngày đóng chung" className="w-full" />
          </div>
          <textarea className="input min-h-[120px] font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1.500.000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
          {bulkErrors.length > 0 && (
            <div>
              {bulkErrors.map((x, i) => (
                <p key={i} className="text-sm text-[var(--danger)]">{x}</p>
              ))}
            </div>
          )}
          <button className="btn-primary" disabled={bulkMutation.isPending}>
            {bulkMutation.isPending ? "Đang ghi…" : "Ghi tất cả"}
          </button>
          {bulkResult && <p className="text-sm text-[var(--ink-secondary)]">{bulkResult}</p>}
        </form>
      )}

      {/* ---------- Bộ lọc ---------- */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div ref={searchWrapRef}>
          <GlassSearchBubble
            value={q}
            onChange={setQ}
            placeholder="Tìm học sinh…"
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="px-1 text-xs font-medium text-[var(--ink-muted)]">Từ ngày</span>
            <VietnameseDatePicker value={fromDate} onChange={setFromDate} ariaLabel="Từ ngày" className="w-[160px]" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="px-1 text-xs font-medium text-[var(--ink-muted)]">Đến ngày</span>
            <VietnameseDatePicker value={toDate} onChange={setToDate} ariaLabel="Đến ngày" className="w-[160px]" />
          </label>
          <GlassFilterPill
            label="Lớp"
            value={classFilter}
            options={(data?.classes ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            onChange={(v) => setClassFilter(v)}
          />
          <MethodMultiSelect
            options={data?.methods ?? [...METHODS]}
            selected={methods}
            onChange={setMethods}
          />
          <GlassFilterPill
            label="Giáo viên"
            value={teacherFilter}
            options={(data?.teachers ?? []).map((t) => ({ value: String(t.id), label: t.name }))}
            onChange={(v) => setTeacherFilter(v)}
          />
          {anyFilterActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-10 whitespace-nowrap px-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {/* ---------- Thẻ tổng toàn bộ (mọi tháng) ---------- */}
      {totals ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            item={{
              label: "Tổng tiền đã thu",
              value: <VND value={totals.totalAmount} />,
              sub: `${totals.totalCount} khoản đóng`,
            }}
          />
          <KpiCard
            item={{
              label: "Số khoản đóng",
              value: totals.totalCount,
              sub: "khoản đóng học phí",
            }}
          />
          {METHODS.map((m) => {
            const g = methodByName.get(m);
            return (
              <KpiCard
                key={m}
                item={{
                  label: m,
                  value: <VND value={g?.amount ?? 0} />,
                  sub: `${g?.count ?? 0} khoản`,
                }}
              />
            );
          })}
        </div>
      ) : totalsQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="soft-panel min-h-[136px] animate-pulse rounded-[22px] p-6" />
          ))}
        </div>
      ) : (
        <p className="text-sm text-[var(--danger)]">
          Không tải được tổng cộng.{" "}
          <button type="button" onClick={() => totalsQuery.refetch()} className="font-medium underline">
            Tải lại
          </button>
        </p>
      )}

      <p className="text-right text-xs text-[var(--ink-muted)]">Bấm vào một dòng để mở hồ sơ học sinh</p>

      {listQuery.isPending && !data ? (
        <TableSkeleton
          columns={[{ width: "w-1/4" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-1/5" }, { width: "w-24" }]}
          rows={8}
        />
      ) : listQuery.isError ? (
        <EmptyState
          title={err || "Không tải được dữ liệu."}
          action={
            <button type="button" onClick={() => listQuery.refetch()} className="btn-primary">
              Tải lại
            </button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState title={anyFilterActive ? "Không có khoản đóng nào khớp bộ lọc." : "Chưa có khoản đóng học phí nào được ghi."} />
      ) : (
        <div className="soft-panel overflow-hidden rounded-[22px]">
          <DataTable>
            <THead>
              <TR>
                <TH>STT</TH>
                <TH>Tên học sinh</TH>
                <TH>Lớp</TH>
                <TH>Ngày học</TH>
                <TH>Giáo viên</TH>
                <TH>Ngày đóng</TH>
                <TH>Kỳ đóng</TH>
                <TH align="right">Số tiền (đồng)</TH>
                <TH>Hình thức</TH>
                <TH>Loại hình</TH>
                <TH>Ghi chú</TH>
                <TH align="right">Tháng</TH>
                <TH align="right">Năm</TH>
                <TH align="right">Quý</TH>
              </TR>
            </THead>
            <tbody>
              {rows.map((r, i) => (
                <TR key={r.id} onClick={() => router.push(`/students/${r.studentId}`)}>
                  <TD><span className="tnum text-[var(--ink-muted)]">{i + 1}</span></TD>
                  <TD><span className="font-medium whitespace-nowrap">{r.studentName}</span></TD>
                  <TD className="whitespace-nowrap">{r.className}</TD>
                  <TD><span className="whitespace-nowrap">{r.studySchedule || "—"}</span></TD>
                  <TD className="whitespace-nowrap">{r.teacherName || "—"}</TD>
                  <TD><span className="whitespace-nowrap tnum">{fmtDateVN(r.date)}</span></TD>
                  <TD className="whitespace-nowrap">{r.period || "—"}</TD>
                  <TD align="right"><span className="font-medium">{formatVNDNumber(r.amount)}</span></TD>
                  <TD><span className="whitespace-nowrap">{r.method}</span></TD>
                  <TD>
                    <span
                      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${
                        r.classType === "Tự mở"
                          ? "bg-[var(--badge-open-bg)] text-[var(--badge-open-text)]"
                          : "bg-[var(--badge-linked-bg)] text-[var(--badge-linked-text)]"
                      }`}
                    >
                      {r.classType === "Tự mở" ? "Tự mở" : "Liên kết"}
                    </span>
                  </TD>
                  <TD><span className="block max-w-[300px] text-[var(--ink-muted)]">{r.note || "—"}</span></TD>
                  <TD align="right">{r.month}</TD>
                  <TD align="right">{r.year}</TD>
                  <TD align="right">{r.quarter}</TD>
                </TR>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[var(--border-subtle)] font-semibold">
                <td className="px-6 py-4" colSpan={7}>
                  Tổng cộng ({rows.length} khoản)
                </td>
                <td className="px-6 py-4 text-right tabular-nums">{formatVNDNumber(filteredTotal)}</td>
                <td colSpan={6} />
              </tr>
            </tfoot>
          </DataTable>
        </div>
      )}
    </div>
  );
}
