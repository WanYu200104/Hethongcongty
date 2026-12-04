"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Select } from "@/components/ui";
import {
  DataTable,
  LedgerMetricStrip,
  TableSkeleton,
  TD,
  TH,
  THead,
  TR,
  VietnameseMonthPicker,
  type MonthValue,
} from "@/components/primitives";
import GlassFilterPill from "@/components/ui/GlassFilterPill";
import GlassSegmentedControl from "@/components/ui/GlassSegmentedControl";
import StatusBubble, { type StatusTone } from "@/components/ui/StatusBubble";
import VietnameseDatePicker from "@/components/ui/VietnameseDatePicker";

export const dynamic = "force-dynamic";

const METHODS = ["Tiền mặt", "Chuyển khoản", "Thầy/Cô"] as const;
const ATT_LABEL: Record<string, string> = {
  present: "Có mặt", excused: "Vắng có phép", unexcused: "Vắng không phép", online: "Online",
};

function fmt(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("vi-VN") + "đ";
}
/* SĐT 10 số hiển thị dạng 0708 984 412; các dạng khác giữ nguyên. */
function fmtPhone(p: string | null | undefined): string {
  if (!p) return "—";
  const d = p.replace(/\D/g, "");
  if (d.length === 10) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return p;
}
/* Ngày ISO yyyy-mm-dd → dd/mm/yyyy (không bao giờ mm/dd/yyyy). */
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}
function studentStatusTone(status: string): StatusTone {
  if (status === "Đang học") return "green";
  if (status === "Bảo lưu") return "amber";
  if (status === "Đã nghỉ") return "red";
  return "slate";
}
function curMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthStrToValue(m: string): MonthValue {
  const [y, mo] = m.split("-").map(Number);
  return { year: y || new Date().getFullYear(), month: mo || 1 };
}
function valueToMonthStr(v: MonthValue): string {
  return `${v.year}-${String(v.month).padStart(2, "0")}`;
}
function curMonthValue(): MonthValue {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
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
async function apiRaw(path: string, opts?: RequestInit): Promise<{ ok: boolean; data?: unknown; error?: string; warning?: string }> {
  const res = await fetch(path, { credentials: "include", ...opts });
  return res.json().catch(() => ({ ok: false, error: `Lỗi ${res.status}` }));
}

type MonthLedger = { month: string; sessions: number; pricePerSession: number; due: number; discount: number; allocated: number; debt: number };
type Enrollment = {
  id: number; classId: number; className: string; status: string;
  startDate: string; endDate: string | null; note?: string;
  ledger?: { months: MonthLedger[]; totalDue: number; totalPaid: number; totalDebt: number; surplus: number };
  totalDue?: number; totalPaid?: number; totalDebt?: number; surplus?: number;
  months?: MonthLedger[];
};
type Payment = { id: number; enrollmentId: number; studentName?: string; className: string; amount: number; date: string; method: string; note?: string };
type Refund = { id: number; enrollmentId: number; month: string; amount: number; date: string; reason?: string; sessionsUsed?: number };
type Transfer = {
  id: number; sourceEnrollmentId: number; targetEnrollmentId?: number | null;
  sourceClassName?: string; targetClassName?: string; targetStudentName?: string;
  amount: number; date: string; note?: string; usedAmount?: number;
};
type Discount = { id: number; enrollmentId: number; kind: string; value: number; reason?: string; startMonth: string; endMonth?: string };
type AttendanceRow = { date: string; className: string; status: string };
type StudentDetail = {
  id: number; code: string; name: string; school: string; phone: string;
  parentName: string; parentPhone: string; address?: string; status: string;
  enrollments: Enrollment[]; payments: Payment[]; refunds: Refund[];
  transfers: Transfer[]; attendance: AttendanceRow[];
};
type Klass = { id: number; name: string };

function enrLedger(e: Enrollment) {
  const l = e.ledger;
  return {
    months: l?.months ?? e.months ?? [],
    totalDue: l?.totalDue ?? e.totalDue ?? 0,
    totalPaid: l?.totalPaid ?? e.totalPaid ?? 0,
    totalDebt: l?.totalDebt ?? e.totalDebt ?? 0,
    surplus: l?.surplus ?? e.surplus ?? 0,
  };
}

const STATUS_OPTIONS = ["Đang học", "Bảo lưu", "Đã nghỉ"];

export default function StudentDetailPage({ params }: { params: { id: string } }) {
  const studentId = params.id;
  const [data, setData] = useState<StudentDetail | null>(null);
  const [classes, setClasses] = useState<Klass[]>([]);
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"tuition" | "attendance">("tuition");

  // personal info edit
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ name: "", code: "", school: "", phone: "", parentName: "", parentPhone: "", address: "", status: "Đang học" });

  // dialogs
  const [payOpen, setPayOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  // pay form
  const [payEnr, setPayEnr] = useState(0);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(todayStr());
  const [payMethod, setPayMethod] = useState<string>("Tiền mặt");
  const [payNote, setPayNote] = useState("");
  const [editPayId, setEditPayId] = useState<number | null>(null);

  // discount form
  const [discEnr, setDiscEnr] = useState(0);
  const [discKind, setDiscKind] = useState<"percent" | "amount">("percent");
  const [discValue, setDiscValue] = useState("");
  const [discReason, setDiscReason] = useState("");
  const [discStart, setDiscStart] = useState(curMonth());
  const [discEnd, setDiscEnd] = useState("");

  // refund form
  const [refEnr, setRefEnr] = useState(0);
  const [refMonth, setRefMonth] = useState(curMonth());
  const [refSessionsUsed, setRefSessionsUsed] = useState("");
  const [suggest, setSuggest] = useState<{ amount: number; percent: number; monthAllocated: number; monthDue: number; sessionsUsed: number; reason: string } | null>(null);
  const [refDate, setRefDate] = useState(todayStr());
  const [refReason, setRefReason] = useState("");

  // transfer form
  const [trSource, setTrSource] = useState(0);
  const [trTargetType, setTrTargetType] = useState<"class" | "student">("class");
  const [trTargetClass, setTrTargetClass] = useState(0);
  const [trTargetStudentQ, setTrTargetStudentQ] = useState("");
  const [trTargetStudents, setTrTargetStudents] = useState<{ id: number; name: string; code: string; enrollments: { id: number; classId: number; className: string }[] }[]>([]);
  const [trTargetStudentId, setTrTargetStudentId] = useState(0);
  const [trTargetEnrollment, setTrTargetEnrollment] = useState(0);
  const [trAmount, setTrAmount] = useState("");
  const [trDate, setTrDate] = useState(todayStr());
  const [trNote, setTrNote] = useState("");
  const [editTransferId, setEditTransferId] = useState<number | null>(null);

  // enroll form
  const [enrClass, setEnrClass] = useState(0);
  const [enrStart, setEnrStart] = useState(todayStr());
  const [enrStatus, setEnrStatus] = useState("Đang học");

  // bulk
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState("");

  // enrollment status edit (per enrollment)
  const [statusEdits, setStatusEdits] = useState<Record<number, { status: string; endDate: string }>>({});

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const d = await api<StudentDetail>(`/api/students/${studentId}`);
      setData(d);
      setF({
        name: d.name, code: d.code, school: d.school || "", phone: d.phone || "",
        parentName: d.parentName || "", parentPhone: d.parentPhone || "",
        address: d.address || "", status: d.status,
      });
      if (d.enrollments?.length && !payEnr) setPayEnr(d.enrollments[0].id);
      if (d.enrollments?.length && !discEnr) setDiscEnr(d.enrollments[0].id);
      if (d.enrollments?.length && !refEnr) setRefEnr(d.enrollments[0].id);
      if (d.enrollments?.length && !trSource) setTrSource(d.enrollments[0].id);
      const all: Discount[] = [];
      for (const e of d.enrollments || []) {
        try {
          const ds = await api<Discount[]>(`/api/discounts?enrollmentId=${e.id}`);
          all.push(...ds);
        } catch { /* không có giảm giá thì thôi */ }
      }
      setDiscounts(all);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không tải được hồ sơ");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api<Klass[]>("/api/classes").then(setClasses).catch(() => {});
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ghi danh đã chuyển đi / đã nhận → khóa chuyển tiếp, bảo lưu, hoàn phí
  const lockedEnrollments = useMemo(() => {
    const s = new Set<number>();
    for (const t of data?.transfers || []) {
      if (t.sourceEnrollmentId) s.add(t.sourceEnrollmentId);
      if (t.targetEnrollmentId) s.add(t.targetEnrollmentId);
    }
    return s;
  }, [data]);

  const totals = useMemo(() => {
    const es = data?.enrollments || [];
    return {
      due: es.reduce((a, e) => a + enrLedger(e).totalDue, 0),
      paid: es.reduce((a, e) => a + enrLedger(e).totalPaid, 0),
      debt: es.reduce((a, e) => a + enrLedger(e).totalDebt, 0),
      surplus: es.reduce((a, e) => a + enrLedger(e).surplus, 0),
    };
  }, [data]);

  const sourceEnr = (data?.enrollments || []).find((e) => e.id === trSource);
  const sourceLedger = sourceEnr ? enrLedger(sourceEnr) : null;

  async function savePersonal(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    try {
      await api(`/api/students/${studentId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, name: f.name.trim() }),
      });
      setEditing(false);
      setMsg("Đã lưu thông tin cá nhân.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không lưu được"); }
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    const amount = Number(payAmount);
    if (!payEnr || !(amount > 0)) { setErr("Chọn ghi danh và nhập số tiền > 0."); return; }
    try {
      if (editPayId) {
        await api(`/api/payments/${editPayId}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editPayId, amount, date: payDate, method: payMethod, note: payNote }),
        });
        setMsg("Đã sửa khoản đóng.");
      } else {
        await api("/api/payments", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enrollmentId: payEnr, amount, date: payDate, method: payMethod, note: payNote }),
        });
        setMsg("Đã ghi nhận khoản đóng. Tiền phân bổ vào tháng nợ cũ nhất trước.");
      }
      setPayOpen(false); setEditPayId(null); setPayAmount(""); setPayNote("");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không lưu được khoản đóng"); }
  }

  async function deletePayment(id: number) {
    if (!confirm("Xóa khoản đóng này? Số tiền phân bổ sẽ được tính lại.")) return;
    setErr(""); setMsg("");
    try {
      await api(`/api/payments/${id}`, { method: "DELETE" });
      setMsg("Đã xóa khoản đóng.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không xóa được"); }
  }

  async function submitDiscount(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    const value = Number(discValue);
    if (!discEnr || !(value > 0)) { setErr("Chọn ghi danh và nhập giá trị giảm > 0."); return; }
    if (discKind === "percent" && value > 100) { setErr("Giảm theo % tối đa 100%."); return; }
    try {
      await api("/api/discounts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollmentId: discEnr, kind: discKind, value, reason: discReason, startMonth: discStart, endMonth: discEnd || undefined }),
      });
      setDiscOpen(false); setDiscValue(""); setDiscReason("");
      setMsg("Đã lưu giảm giá.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không lưu được giảm giá"); }
  }

  // sessionsUsed mặc định: chỉ đếm buổi ĐÃ DIỄN RA tới hôm nay (không đếm buổi tương lai)
  async function computeSessionsUsed(enrollmentId: number, month: string): Promise<number> {
    const enr = (data?.enrollments || []).find((e) => e.id === enrollmentId);
    if (!enr) return 0;
    try {
      const cls = await api<{ sessions: { date: string; isCancelled: boolean; isHoliday: boolean }[] }>(`/api/classes/${enr.classId}?month=${month}`);
      const today = todayStr();
      return (cls.sessions || []).filter((s) => s.date <= today && !s.isCancelled && !s.isHoliday).length;
    } catch {
      return 0;
    }
  }

  async function fetchSuggest() {
    setErr(""); setSuggest(null);
    if (!refEnr) { setErr("Chọn ghi danh."); return; }
    const used = refSessionsUsed === "" ? await computeSessionsUsed(refEnr, refMonth) : Number(refSessionsUsed);
    try {
      const s = await api<{ amount: number; percent: number; monthAllocated: number; monthDue: number; sessionsUsed: number; reason: string }>(
        `/api/refunds/suggest?enrollmentId=${refEnr}&month=${refMonth}&sessionsUsed=${used}`
      );
      setSuggest(s);
      setRefSessionsUsed(String(s.sessionsUsed));
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không lấy được gợi ý hoàn phí"); }
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    if (!suggest) { setErr("Bấm “Lấy gợi ý” trước khi lưu hoàn phí."); return; }
    try {
      await api("/api/refunds", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollmentId: refEnr, month: refMonth, amount: suggest.amount, date: refDate, reason: refReason || suggest.reason, sessionsUsed: suggest.sessionsUsed }),
      });
      setRefundOpen(false); setSuggest(null); setRefReason("");
      setMsg("Đã lưu hoàn phí.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không lưu được hoàn phí"); }
  }

  async function searchTargetStudents() {
    if (!trTargetStudentQ.trim()) return;
    try {
      const list = await api<{ id: number; name: string; code: string; enrollments: { id: number; classId: number; className: string }[] }[]>(`/api/students?q=${encodeURIComponent(trTargetStudentQ.trim())}`);
      setTrTargetStudents(list);
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không tìm được học sinh"); }
  }

  async function submitTransfer(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    const amount = Number(trAmount);
    if (!trSource || !(amount > 0)) { setErr("Chọn ghi danh nguồn và nhập số tiền > 0."); return; }
    if (sourceLedger && amount > sourceLedger.totalPaid) { setErr(`Số tiền chuyển không vượt quá tổng đã đóng của ghi danh nguồn (${fmt(sourceLedger.totalPaid)}).`); return; }
    const body: Record<string, unknown> = {
      sourceEnrollmentId: trSource, amount, date: trDate, note: trNote,
      targetType: trTargetType,
    };
    if (trTargetType === "class") {
      if (!trTargetClass) { setErr("Chọn lớp nhận."); return; }
      body.targetClassId = trTargetClass;
    } else {
      if (!trTargetStudentId || !trTargetEnrollment) { setErr("Chọn học sinh nhận và lớp nhận."); return; }
      body.targetStudentId = trTargetStudentId;
      body.targetEnrollmentId = trTargetEnrollment;
    }
    try {
      if (editTransferId) {
        await api(`/api/transfers/${editTransferId}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, id: editTransferId }),
        });
        setMsg("Đã sửa khoản chuyển.");
      } else {
        await api("/api/transfers", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        setMsg("Đã chuyển học phí. Ghi danh nguồn giảm tổng đã đóng và tăng còn nợ đúng số tiền; bên nhận tăng tổng đã đóng.");
      }
      setTransferOpen(false); setEditTransferId(null); setTrAmount(""); setTrNote("");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không chuyển được học phí"); }
  }

  async function deleteTransfer(t: Transfer) {
    if (!confirm(`Xóa khoản chuyển ${fmt(t.amount)} ngày ${t.date}? Sẽ hoàn tác cả 2 bên.`)) return;
    setErr(""); setMsg("");
    const r = await apiRaw(`/api/transfers/${t.id}`, { method: "DELETE" });
    if (!r.ok) {
      // Server trả cảnh báo khi bên nhận đã dùng một phần tiền (kèm số tiền đã dùng)
      setErr(r.error || r.warning || "Không xóa được khoản chuyển");
      return;
    }
    if (r.warning) setMsg(`Đã xóa khoản chuyển. Lưu ý: ${r.warning}`);
    else setMsg("Đã xóa khoản chuyển và hoàn tác 2 bên.");
    await load();
  }

  async function submitEnroll(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setMsg("");
    if (!enrClass || !enrStart) { setErr("Chọn lớp và ngày bắt đầu học."); return; }
    try {
      await api("/api/enrollments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: Number(studentId), classId: enrClass, startDate: enrStart, status: enrStatus }),
      });
      setEnrollOpen(false);
      setMsg("Đã thêm ghi danh mới.");
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không thêm được ghi danh"); }
  }

  async function saveEnrollmentStatus(enr: Enrollment) {
    const edit = statusEdits[enr.id];
    if (!edit) return;
    setErr(""); setMsg("");
    // Luôn cập nhật ngày nghỉ/bảo lưu (endDate) cùng lúc với trạng thái
    if ((edit.status === "Đã nghỉ" || edit.status === "Bảo lưu") && !edit.endDate) {
      setErr("Nhập ngày nghỉ / ngày bảo lưu khi đổi trạng thái sang “Đã nghỉ” hoặc “Bảo lưu”.");
      return;
    }
    try {
      await api(`/api/enrollments/${enr.id}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: enr.id, studentId: Number(studentId), classId: enr.classId,
          startDate: enr.startDate, endDate: edit.endDate || null,
          status: edit.status, note: enr.note || "",
        }),
      });
      setMsg(`Đã cập nhật trạng thái ghi danh ${enr.className} → ${edit.status}.`);
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không cập nhật được trạng thái"); }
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
      await load();
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : "Không thêm được hàng loạt"); }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="soft-panel p-6">
          <div className="skeleton h-[26px] w-64" />
          <div className="mt-3 flex gap-2">
            <div className="skeleton h-8 w-28 rounded-full" />
            <div className="skeleton h-8 w-28 rounded-full" />
          </div>
        </div>
        <TableSkeleton columns={[{ width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }, { width: "w-1/4" }]} rows={8} />
      </div>
    );
  }
  if (!data) return <p className="text-sm text-[var(--danger)]">{err || "Không tìm thấy học sinh."}</p>;

  const enrollmentOptions = (data.enrollments || []).map((e) => ({ value: e.id, label: `${e.className} (${e.status})` }));
  const editingTransferSourceId = data.transfers.find((t) => t.id === editTransferId)?.sourceEnrollmentId ?? -1;
  const trSourceOptions = (data.enrollments || [])
    .filter((e) => !lockedEnrollments.has(e.id) || e.id === editingTransferSourceId || e.id === trSource)
    .map((e) => ({
      value: e.id,
      label: `${e.className} (${e.status})${lockedEnrollments.has(e.id) && e.id !== editingTransferSourceId ? " — đã chuyển, khóa" : ""}`,
    }));

  return (
    <div className="space-y-6">
      {/* Hero hồ sơ */}
      <header className="soft-panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="min-w-0">
          <Link
            href="/students"
            className="glass-bubble mb-3 inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            ← Danh sách học sinh
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-[var(--ink-primary)]">
              {data.name}
            </h1>
            <StatusBubble tone={studentStatusTone(data.status)} className="whitespace-nowrap">
              {data.status}
            </StatusBubble>
          </div>
          <p className="tnum mt-1.5 text-[13.5px] text-[var(--ink-secondary)]">
            {data.code}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="glass-bubble flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 ease-[var(--ease-snap)] hover:text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            {editing ? "Đóng chỉnh sửa" : "Chỉnh sửa hồ sơ"}
          </button>
          <button
            type="button"
            onClick={() => setEnrollOpen((v) => !v)}
            className="glossy-espresso flex h-10 items-center rounded-full px-4 text-[13.5px] font-semibold text-white transition-opacity duration-150 ease-[var(--ease-snap)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)]"
          >
            + Ghi danh lớp mới
          </button>
        </div>
      </header>
      {err && <p className="border-l-2 border-[var(--danger)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--danger)]">{err}</p>}
      {msg && <p className="border-l-2 border-[var(--dot-positive)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--ink-secondary)]">{msg}</p>}

      {/* Thông tin cá nhân */}
      <section className="soft-panel p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-[var(--ink-primary)]">Thông tin cá nhân</h2>
        </div>
        {editing ? (
          <form onSubmit={savePersonal} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div><label className="label">Họ tên *</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><label className="label">Mã HS (tự sinh HS-0001, sửa được)</label><input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
            <div><label className="label">Trường</label><input className="input" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })} /></div>
            <div><label className="label">SĐT học sinh</label><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div><label className="label">Họ tên phụ huynh</label><input className="input" value={f.parentName} onChange={(e) => setF({ ...f, parentName: e.target.value })} /></div>
            <div><label className="label">SĐT phụ huynh</label><input className="input" value={f.parentPhone} onChange={(e) => setF({ ...f, parentPhone: e.target.value })} /></div>
            <div><label className="label">Địa chỉ</label><input className="input" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
            <div>
              <label className="label">Tình trạng</label>
              <Select
                value={f.status}
                options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
                onChange={(v) => setF({ ...f, status: String(v) })}
                ariaLabel="Tình trạng học sinh"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3"><button className="btn-primary">Lưu thông tin</button></div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-3">
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">Họ tên</dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{data.name}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">Mã HS</dt>
              <dd className="tnum mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{data.code}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">Trường</dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{data.school || "—"}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">SĐT học sinh</dt>
              <dd className="tnum mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{fmtPhone(data.phone)}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">Phụ huynh</dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{data.parentName || "—"}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">SĐT phụ huynh</dt>
              <dd className="tnum mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{fmtPhone(data.parentPhone)}</dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-[var(--ink-muted)]">Địa chỉ</dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink-primary)]">{data.address || "—"}</dd>
            </div>
          </dl>
        )}

        {/* Ghi danh theo lớp */}
        <h3 className="mt-6 text-[18px] font-semibold text-[var(--ink-primary)]">Ghi danh theo lớp</h3>
        <div className="mt-3 space-y-3">
          {(data.enrollments || []).map((e) => {
            const locked = lockedEnrollments.has(e.id);
            const edit = statusEdits[e.id] ?? { status: e.status, endDate: e.endDate || "" };
            const dirty = !!statusEdits[e.id];
            return (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[var(--surface-subtle)] p-4">
                <div className="min-w-0">
                  <Link className="text-[15px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]" href={`/classes/${e.classId}`}>{e.className}</Link>
                  <p className="tnum mt-1 text-[13px] text-[var(--ink-secondary)]">
                    Bắt đầu: {fmtDate(e.startDate)}
                    {e.endDate ? ` · Nghỉ/bảo lưu: ${fmtDate(e.endDate)}` : ""}
                  </p>
                  {locked && <p className="mt-1 text-xs text-[var(--ink-muted)]">Đã chuyển học phí — khóa chuyển tiếp / bảo lưu / hoàn phí</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {locked ? (
                    <span className="text-[13.5px] text-[var(--ink-secondary)]">{edit.status}</span>
                  ) : (
                    <GlassFilterPill
                      label="Trạng thái"
                      value={edit.status}
                      allowClear={false}
                      options={["Đang học", "Bảo lưu", "Đã nghỉ", "Chuyển lớp"].map((s) => ({ value: s, label: s }))}
                      onChange={(v) => {
                        if (v) setStatusEdits({ ...statusEdits, [e.id]: { ...edit, status: v } });
                      }}
                    />
                  )}
                  <VietnameseDatePicker
                    value={edit.endDate}
                    onChange={(iso) => setStatusEdits({ ...statusEdits, [e.id]: { ...edit, endDate: iso } })}
                    placeholder="Ngày nghỉ / bảo lưu"
                    disabled={locked}
                    ariaLabel={`Ngày nghỉ hoặc ngày bảo lưu của ghi danh ${e.className}`}
                    className="w-52"
                  />
                  <button
                    type="button"
                    disabled={locked || !dirty}
                    onClick={() => saveEnrollmentStatus(e)}
                    className={`flex h-10 items-center rounded-full px-4 text-[13.5px] font-semibold transition-all duration-150 ease-[var(--ease-snap)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-halo)] disabled:opacity-50 ${
                      dirty
                        ? "glossy-espresso text-white hover:opacity-90"
                        : "glass-bubble text-[var(--ink-secondary)]"
                    }`}
                  >
                    Lưu
                  </button>
                </div>
              </div>
            );
          })}
          {(data.enrollments || []).length === 0 && <p className="text-sm text-[var(--ink-muted)]">Chưa ghi danh lớp nào.</p>}
        </div>
        {enrollOpen && (
          <form onSubmit={submitEnroll} className="card mt-3 flex flex-wrap items-end gap-3 p-4">
            <div><label className="label">Lớp</label>
              <div className="w-52">
                <Select
                  value={enrClass}
                  options={[{ value: 0, label: "— Chọn lớp —" }, ...classes.map((c) => ({ value: c.id, label: c.name }))]}
                  onChange={(v) => setEnrClass(Number(v))}
                  ariaLabel="Lớp ghi danh mới"
                />
              </div>
            </div>
            <div><label className="label">Ngày bắt đầu học *</label>
              <VietnameseDatePicker value={enrStart} onChange={setEnrStart} ariaLabel="Ngày bắt đầu học" className="w-52" />
            </div>
            <div><label className="label">Trạng thái</label>
              <div className="w-36">
                <Select
                  value={enrStatus}
                  options={["Đang học", "Bảo lưu"].map((s) => ({ value: s, label: s }))}
                  onChange={(v) => setEnrStatus(String(v))}
                  ariaLabel="Trạng thái ghi danh mới"
                />
              </div>
            </div>
            <button className="btn-primary">Thêm ghi danh</button>
          </form>
        )}
      </section>

      {/* Tabs học phí / điểm danh */}
      <div className="soft-panel p-6">
        <GlassSegmentedControl
          items={[
            { id: "tuition", label: "Học phí" },
            { id: "attendance", label: "Buổi học & điểm danh" },
          ]}
          value={tab}
          onChange={(id) => setTab(id as "tuition" | "attendance")}
        />
      </div>

      {tab === "tuition" && (
        <div className="space-y-4">
          <div className="card p-5">
            <LedgerMetricStrip
              items={[
                { label: "Tổng cần đóng", value: fmt(totals.due) },
                { label: "Đã đóng", value: fmt(totals.paid) },
                { label: "Còn nợ", value: fmt(totals.debt) },
                { label: "Đóng dư (chuyển tháng sau)", value: fmt(totals.surplus) },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => setDiscOpen((v) => !v)}>Giảm giá</button>
              <button className="btn-ghost" onClick={() => setRefundOpen((v) => !v)}>Hoàn phí</button>
              <button className="btn-ghost" onClick={() => { setTransferOpen((v) => !v); setEditTransferId(null); }}>Chuyển học phí</button>
              <button className="btn-ghost" onClick={() => setBulkOpen((v) => !v)}>Thêm học phí hàng loạt</button>
            </div>
            <button className="btn-primary" onClick={() => { setPayOpen((v) => !v); setEditPayId(null); }}>Thu tiền</button>
          </div>

          {/* Thu tiền */}
          {payOpen && (
            <form onSubmit={submitPayment} className="card space-y-3 p-5">
              <h3 className="text-[18px] font-semibold text-[var(--ink-primary)]">{editPayId ? "Sửa khoản đóng" : "Thu tiền"}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <Select
                    value={payEnr}
                    options={enrollmentOptions}
                    onChange={(v) => setPayEnr(Number(v))}
                    ariaLabel="Ghi danh thu tiền"
                  />
                </div>
                <div><label className="label">Số tiền (đ) *</label><input className="input" type="number" min={1} step={1000} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></div>
                <div><label className="label">Ngày đóng</label>
                  <VietnameseDatePicker value={payDate} onChange={setPayDate} ariaLabel="Ngày đóng" className="w-full" />
                </div>
                <div><label className="label">Hình thức</label>
                  <Select
                    value={payMethod}
                    options={METHODS.map((m) => ({ value: m, label: m }))}
                    onChange={(v) => setPayMethod(String(v))}
                    ariaLabel="Hình thức đóng tiền"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4"><label className="label">Ghi chú</label><input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} /></div>
              </div>
              <p className="text-xs leading-[1.45] text-[var(--ink-muted)]">Chỉ có 3 hình thức: Tiền mặt, Chuyển khoản, Thầy/Cô. Tiền phân bổ vào tháng nợ cũ nhất trước, dư chuyển tháng sau.</p>
              <button className="btn-primary">{editPayId ? "Lưu sửa" : "Ghi nhận"}</button>
            </form>
          )}

          {/* Giảm giá */}
          {discOpen && (
            <form onSubmit={submitDiscount} className="card space-y-3 p-5">
              <h3 className="text-[18px] font-semibold text-[var(--ink-primary)]">Giảm giá</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <Select
                    value={discEnr}
                    options={enrollmentOptions}
                    onChange={(v) => setDiscEnr(Number(v))}
                    ariaLabel="Ghi danh giảm giá"
                  />
                </div>
                <div><label className="label">Loại giảm</label>
                  <Select
                    value={discKind}
                    options={[{ value: "percent", label: "Phần trăm (%)" }, { value: "amount", label: "Số tiền cố định (đ)" }]}
                    onChange={(v) => setDiscKind(v as "percent" | "amount")}
                    ariaLabel="Loại giảm giá"
                  />
                </div>
                <div><label className="label">Giá trị *</label><input className="input" type="number" min={1} value={discValue} onChange={(e) => setDiscValue(e.target.value)} /></div>
                <div><label className="label">Lý do</label><input className="input" value={discReason} onChange={(e) => setDiscReason(e.target.value)} placeholder="vd: HS đặc biệt giảm 50% cả năm" /></div>
                <div>
                  <label className="label">Từ tháng</label>
                  <VietnameseMonthPicker value={monthStrToValue(discStart)} onChange={(v) => setDiscStart(valueToMonthStr(v))} />
                </div>
                <div>
                  <label className="label">Đến tháng (để trống = không giới hạn)</label>
                  <div className="flex items-center gap-2">
                    <VietnameseMonthPicker value={discEnd ? monthStrToValue(discEnd) : curMonthValue()} onChange={(v) => setDiscEnd(valueToMonthStr(v))} />
                    {discEnd && (
                      <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setDiscEnd("")}>Không giới hạn</button>
                    )}
                  </div>
                </div>
              </div>
              <button className="btn-primary">Lưu giảm giá</button>
            </form>
          )}

          {/* Hoàn phí */}
          {refundOpen && (
            <form onSubmit={submitRefund} className="card space-y-3 p-5">
              <h3 className="text-[18px] font-semibold text-[var(--ink-primary)]">Hoàn phí</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <Select
                    value={refEnr}
                    options={(data.enrollments || []).map((e) => {
                      const locked = lockedEnrollments.has(e.id);
                      return { value: e.id, label: `${e.className}${locked ? " (đã chuyển — khóa hoàn phí)" : ""}` };
                    })}
                    onChange={(v) => { setRefEnr(Number(v)); setSuggest(null); }}
                    ariaLabel="Ghi danh hoàn phí"
                  />
                </div>
                <div>
                  <label className="label">Tháng hoàn</label>
                  <VietnameseMonthPicker value={monthStrToValue(refMonth)} onChange={(v) => { setRefMonth(valueToMonthStr(v)); setSuggest(null); }} />
                </div>
                <div><label className="label">Số buổi đã dùng (để trống = tự đếm buổi đã diễn ra)</label><input className="input" type="number" min={0} value={refSessionsUsed} onChange={(e) => setRefSessionsUsed(e.target.value)} placeholder="Tự đếm" /></div>
                <div><label className="label">Ngày hoàn</label>
                  <VietnameseDatePicker value={refDate} onChange={setRefDate} ariaLabel="Ngày hoàn" className="w-full" />
                </div>
                <div className="sm:col-span-2 lg:col-span-4"><label className="label">Lý do</label><input className="input" value={refReason} onChange={(e) => setRefReason(e.target.value)} placeholder="Mặc định lấy theo gợi ý" /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={fetchSuggest}>Lấy gợi ý</button>
                {suggest && <button className="btn-primary">Lưu hoàn phí {fmt(suggest.amount)}</button>}
              </div>
              {suggest && (
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-sm leading-[1.45]">
                  <p className="tabular-nums">Gợi ý: hoàn <strong>{fmt(suggest.amount)}</strong> ({suggest.percent}%) — tháng {refMonth}: đã đóng {fmt(suggest.monthAllocated)} / phải đóng {fmt(suggest.monthDue)}, đã dùng {suggest.sessionsUsed} buổi.</p>
                  <p className="text-[var(--ink-secondary)]">{suggest.reason}</p>
                  <p className="text-xs text-[var(--ink-muted)]">Quy tắc: trước buổi đầu hoàn 100% tiền đã đóng của tháng; đã dùng 1–2 buổi hoàn 50% phần còn lại; từ 3 buổi trở lên không hoàn tháng đó (theo Cài đặt).</p>
                </div>
              )}
              {lockedEnrollments.has(refEnr) && <p className="text-sm text-[var(--dot-warning)]">Ghi danh này đã chuyển/nhận học phí nên bị khóa hoàn phí.</p>}
            </form>
          )}

          {/* Chuyển học phí */}
          {transferOpen && (
            <form onSubmit={submitTransfer} className="card space-y-3 p-5">
              <h3 className="text-[18px] font-semibold text-[var(--ink-primary)]">{editTransferId ? "Sửa khoản chuyển" : "Chuyển học phí"}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><label className="label">Ghi danh nguồn</label>
                  <Select
                    value={trSource}
                    options={trSourceOptions}
                    onChange={(v) => { setTrSource(Number(v)); setTrAmount(""); }}
                    ariaLabel="Ghi danh nguồn"
                  />
                  {sourceLedger && <p className="mt-1 text-xs tabular-nums text-[var(--ink-muted)]">Số dư (đóng dư): {fmt(sourceLedger.surplus)} · Tổng đã đóng: {fmt(sourceLedger.totalPaid)} · Còn nợ: {fmt(sourceLedger.totalDebt)}</p>}
                </div>
                <div><label className="label">Số tiền chuyển (đ) *</label><input className="input" type="number" min={1} step={1000} value={trAmount} onChange={(e) => setTrAmount(e.target.value)} placeholder={sourceLedger ? String(sourceLedger.surplus || sourceLedger.totalPaid) : ""} />
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">Điền sẵn số dư; sửa được; phải &gt; 0 và ≤ tổng đã đóng của ghi danh nguồn.</p>
                </div>
                <div><label className="label">Ngày chuyển</label>
                  <VietnameseDatePicker value={trDate} onChange={setTrDate} ariaLabel="Ngày chuyển" className="w-full" />
                </div>
                <div><label className="label">Chuyển tới</label>
                  <Select
                    value={trTargetType}
                    options={[{ value: "class", label: "Lớp khác của cùng học sinh" }, { value: "student", label: "Chuyển quyền cho học sinh khác" }]}
                    onChange={(v) => setTrTargetType(v as "class" | "student")}
                    ariaLabel="Chuyển tới"
                  />
                </div>
                {trTargetType === "class" ? (
                  <div><label className="label">Lớp nhận</label>
                    <Select
                      value={trTargetClass}
                      options={[{ value: 0, label: "— Chọn lớp —" }, ...classes.filter((c) => !(data.enrollments || []).some((e) => e.classId === c.id)).map((c) => ({ value: c.id, label: c.name }))]}
                      onChange={(v) => setTrTargetClass(Number(v))}
                      ariaLabel="Lớp nhận"
                    />
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">Lớp nhận đắt hơn → thu thêm chênh lệch; rẻ hơn → không hoàn.</p>
                  </div>
                ) : (
                  <>
                    <div><label className="label">Học sinh nhận (tìm theo tên/mã)</label>
                      <div className="flex gap-2">
                        <input className="input" value={trTargetStudentQ} onChange={(e) => setTrTargetStudentQ(e.target.value)} placeholder="vd: Nguyễn Văn A" />
                        <button type="button" className="btn-ghost px-3" onClick={searchTargetStudents}>Tìm</button>
                      </div>
                    </div>
                    <div><label className="label">Chọn học sinh + lớp nhận</label>
                      <Select
                        value={trTargetStudentId}
                        options={[{ value: 0, label: "— Chọn học sinh —" }, ...trTargetStudents.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }))]}
                        onChange={(v) => { setTrTargetStudentId(Number(v)); setTrTargetEnrollment(0); }}
                        ariaLabel="Học sinh nhận"
                      />
                      <div className="mt-2">
                        <Select
                          value={trTargetEnrollment}
                          options={[{ value: 0, label: "— Chọn lớp nhận —" }, ...(trTargetStudents.find((s) => s.id === trTargetStudentId)?.enrollments || []).map((e) => ({ value: e.id, label: e.className }))]}
                          onChange={(v) => setTrTargetEnrollment(Number(v))}
                          ariaLabel="Lớp nhận của học sinh"
                        />
                      </div>
                    </div>
                  </>
                )}
                <div className="sm:col-span-2 lg:col-span-3"><label className="label">Ghi chú</label><input className="input" value={trNote} onChange={(e) => setTrNote(e.target.value)} /></div>
              </div>
              <p className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs leading-[1.45] text-[var(--ink-secondary)]">
                Hạch toán: chuyển đi làm giảm tổng đã đóng và tăng còn nợ của ghi danh nguồn đúng số tiền; bên nhận tăng tổng đã đóng.
                Chuyển sang lớp khác: ghi danh cũ → “Chuyển lớp” + ngày kết thúc, tạo ghi danh mới. Chỉ chuyển một lần — ghi danh đã chuyển đi/đã nhận thì khóa chuyển tiếp, bảo lưu và hoàn phí.
              </p>
              <button className="btn-primary">{editTransferId ? "Lưu sửa khoản chuyển" : "Chuyển học phí"}</button>
            </form>
          )}

          {/* Thêm học phí hàng loạt */}
          {bulkOpen && (
            <form onSubmit={submitBulk} className="card space-y-3 p-5">
              <h3 className="text-[18px] font-semibold text-[var(--ink-primary)]">Thêm học phí hàng loạt</h3>
              <p className="text-xs leading-[1.45] text-[var(--ink-muted)]">Mỗi dòng một khoản, đúng dạng: <code>Họ tên; Tên lớp; Số tiền; Hình thức; Ghi chú</code> — Hình thức chỉ: Tiền mặt / Chuyển khoản / Thầy/Cô.</p>
              <textarea className="input h-auto min-h-[120px] py-2 font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1500000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
              <button className="btn-primary">Thêm hàng loạt</button>
              {bulkResult && <p className="text-sm text-[var(--ink-secondary)]">{bulkResult}</p>}
            </form>
          )}

          {/* Sổ học phí theo ghi danh */}
          <section className="card p-5">
            <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Sổ học phí theo lớp</h3>
            {(data.enrollments || []).map((e) => {
              const l = enrLedger(e);
              return (
                <div key={e.id} className="mb-4">
                  <p className="mb-1 text-[13.5px] leading-[1.45] tabular-nums"><span className="font-medium">{e.className}</span> — {e.status} · Cần đóng {fmt(l.totalDue)} · Đã đóng {fmt(l.totalPaid)} · Còn nợ {fmt(l.totalDebt)} · Dư {fmt(l.surplus)}</p>
                  <DataTable>
                    <THead>
                      <TR>
                        <TH>Tháng</TH>
                        <TH align="right">Buổi</TH>
                        <TH align="right">Giá/buổi</TH>
                        <TH align="right">Phải đóng</TH>
                        <TH align="right">Giảm giá</TH>
                        <TH align="right">Đã phân bổ</TH>
                        <TH align="right">Còn nợ</TH>
                      </TR>
                    </THead>
                    <tbody>
                      {l.months.map((m) => (
                        <TR key={m.month}>
                          <TD className="tabular-nums">{m.month}</TD>
                          <TD align="right">{m.sessions}</TD>
                          <TD align="right">{fmt(m.pricePerSession)}</TD>
                          <TD align="right">{fmt(m.due)}</TD>
                          <TD align="right">{fmt(m.discount)}</TD>
                          <TD align="right">{fmt(m.allocated)}</TD>
                          <TD align="right">{fmt(m.debt)}</TD>
                        </TR>
                      ))}
                      {l.months.length === 0 && (
                        <tr className="border-b border-[var(--border-subtle)]">
                          <td colSpan={7} className="px-3 py-3 text-center text-[var(--ink-muted)] first:pl-0 last:pr-0">Chưa có tháng nào (ghi danh thiếu ngày bắt đầu thì tính 0 buổi ở mọi nơi).</td>
                        </tr>
                      )}
                    </tbody>
                  </DataTable>
                </div>
              );
            })}
          </section>

          {/* Lịch sử đóng tiền */}
          <section className="card p-5">
            <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Lịch sử đóng tiền</h3>
            <DataTable>
              <THead>
                <TR>
                  <TH>Ngày</TH>
                  <TH>Lớp</TH>
                  <TH align="right">Số tiền</TH>
                  <TH>Hình thức</TH>
                  <TH>Ghi chú</TH>
                  <TH>{""}</TH>
                </TR>
              </THead>
              <tbody>
                {(data.payments || []).map((p) => (
                  <TR key={p.id}>
                    <TD className="tabular-nums">{p.date}</TD>
                    <TD>{p.className}</TD>
                    <TD align="right">{fmt(p.amount)}</TD>
                    <TD>{p.method}</TD>
                    <TD>{p.note || "—"}</TD>
                    <TD align="right" className="whitespace-nowrap">
                      <button className="mr-2 text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)]" onClick={() => { setEditPayId(p.id); setPayEnr(p.enrollmentId); setPayAmount(String(p.amount)); setPayDate(p.date); setPayMethod(p.method); setPayNote(p.note || ""); setPayOpen(true); }}>Sửa</button>
                      <button className="text-[var(--danger)] underline" onClick={() => deletePayment(p.id)}>Xóa</button>
                    </TD>
                  </TR>
                ))}
                {(data.payments || []).length === 0 && (
                  <tr className="border-b border-[var(--border-subtle)]">
                    <td colSpan={6} className="px-3 py-3 text-center text-[var(--ink-muted)] first:pl-0 last:pr-0">Chưa có khoản đóng nào.</td>
                  </tr>
                )}
              </tbody>
            </DataTable>
          </section>

          {/* Giảm giá */}
          {discounts.length > 0 && (
            <section className="card p-5">
              <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Giảm giá đang áp dụng</h3>
              <ul className="space-y-1 text-[13.5px] leading-[1.45]">
                {discounts.map((d) => {
                  const enr = (data.enrollments || []).find((e) => e.id === d.enrollmentId);
                  return (
                    <li key={d.id} className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums">{enr?.className}: {d.kind === "percent" ? `${d.value}%` : fmt(d.value)} — {d.reason || "—"} ({d.startMonth}{d.endMonth ? ` → ${d.endMonth}` : " → …"})</span>
                      <button className="text-[var(--danger)] underline" onClick={async () => { if (!confirm("Xóa giảm giá này?")) return; await api(`/api/discounts/${d.id}`, { method: "DELETE" }); await load(); }}>Xóa</button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Hoàn phí */}
          <section className="card p-5">
            <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Hoàn phí</h3>
            {(data.refunds || []).length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">Chưa có khoản hoàn phí nào.</p>
            ) : (
              <ul className="space-y-1 text-[13.5px] leading-[1.45]">
                {(data.refunds || []).map((r) => (
                  <li key={r.id} className="tabular-nums">{r.date} · Tháng {r.month} · {fmt(r.amount)} · {r.reason || ""} {r.sessionsUsed != null ? `(đã dùng ${r.sessionsUsed} buổi)` : ""}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Chuyển học phí */}
          <section className="card p-5">
            <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Chuyển học phí</h3>
            {(data.transfers || []).length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">Chưa có khoản chuyển nào.</p>
            ) : (
              <ul className="space-y-2 text-[13.5px] leading-[1.45]">
                {(data.transfers || []).map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{t.date} · {fmt(t.amount)} · {t.sourceClassName || "Nguồn"} → {t.targetStudentName ? `${t.targetStudentName} — ` : ""}{t.targetClassName || "Lớp nhận"}{t.note ? ` · ${t.note}` : ""}</span>
                    <button className="text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)]" onClick={() => {
                      setEditTransferId(t.id); setTrSource(t.sourceEnrollmentId); setTrAmount(String(t.amount));
                      setTrDate(t.date); setTrNote(t.note || ""); setTransferOpen(true);
                    }}>Sửa</button>
                    <button className="text-[var(--danger)] underline" onClick={() => deleteTransfer(t)}>Xóa (hoàn tác 2 bên)</button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs leading-[1.45] text-[var(--ink-muted)]">Xóa khoản chuyển sẽ hoàn tác cả 2 bên và khôi phục trạng thái ghi danh nguồn. Nếu bên nhận đã dùng một phần tiền, hệ thống hiện cảnh báo kèm số tiền đã dùng.</p>
          </section>
        </div>
      )}

      {tab === "attendance" && (
        <section className="card p-5">
          <h3 className="mb-2 text-[18px] font-semibold text-[var(--ink-primary)]">Buổi học &amp; điểm danh</h3>
          <p className="mb-3 text-xs leading-[1.45] text-[var(--ink-muted)]">Chỉ liệt kê buổi từ ngày bắt đầu học của học sinh. Vắng có phép/không phép vẫn tính tiền buổi đó; chỉ buổi trung tâm hủy/lễ mới không tính tiền.</p>
          {(data.attendance || []).length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">Chưa có buổi học nào được ghi nhận.</p>
          ) : (
            <DataTable>
              <THead>
                <TR>
                  <TH>Ngày</TH>
                  <TH>Lớp</TH>
                  <TH>Điểm danh</TH>
                </TR>
              </THead>
              <tbody>
                {[...(data.attendance || [])].sort((a, b) => b.date.localeCompare(a.date)).map((a, i) => (
                  <TR key={`${a.date}-${a.className}-${i}`}>
                    <TD className="tabular-nums">{a.date}</TD>
                    <TD>{a.className}</TD>
                    <TD>{ATT_LABEL[a.status] || a.status || "Chưa điểm danh"}</TD>
                  </TR>
                ))}
              </tbody>
            </DataTable>
          )}
        </section>
      )}
    </div>
  );
}
