"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export const dynamic = "force-dynamic";

const METHODS = ["Tiền mặt", "Chuyển khoản", "Thầy/Cô"] as const;
const ATT_LABEL: Record<string, string> = {
  present: "Có mặt", excused: "Vắng có phép", unexcused: "Vắng không phép", online: "Online",
};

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
        setMsg("Đã ghi nhận khoản đóng. Tiền phân bổ FIFO vào tháng nợ cũ nhất trước.");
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

  if (loading && !data) return <p className="text-sm text-stone-500">Đang tải…</p>;
  if (!data) return <p className="text-sm text-red-600">{err || "Không tìm thấy học sinh."}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/students" className="btn-ghost px-3 py-1 text-sm">← Học sinh</Link>
        <h1 className="text-xl font-bold">{data.name}</h1>
        <span className="text-sm text-stone-500">{data.code} · {data.status}</span>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {msg && <p className="text-sm text-green-700 dark:text-green-400">{msg}</p>}

      {/* Thông tin cá nhân */}
      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Thông tin cá nhân học sinh</h2>
          <button className="btn-ghost px-3 py-1 text-sm" onClick={() => setEditing((v) => !v)}>{editing ? "Đóng" : "Sửa"}</button>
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
            <div><label className="label">Tình trạng</label>
              <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                <option>Đang học</option><option>Bảo lưu</option><option>Đã nghỉ</option>
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3"><button className="btn-primary">Lưu thông tin</button></div>
          </form>
        ) : (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="label">Họ tên</dt><dd className="font-medium">{data.name}</dd></div>
            <div><dt className="label">Mã HS</dt><dd>{data.code}</dd></div>
            <div><dt className="label">Trường</dt><dd>{data.school || "—"}</dd></div>
            <div><dt className="label">SĐT học sinh</dt><dd>{data.phone || "—"}</dd></div>
            <div><dt className="label">Họ tên phụ huynh</dt><dd>{data.parentName || "—"}</dd></div>
            <div><dt className="label">SĐT phụ huynh</dt><dd>{data.parentPhone || "—"}</dd></div>
            <div><dt className="label">Địa chỉ</dt><dd>{data.address || "—"}</dd></div>
            <div><dt className="label">Tình trạng</dt><dd>{data.status}</dd></div>
          </dl>
        )}

        {/* Ghi danh theo lớp */}
        <h3 className="mt-4 font-semibold">Ghi danh theo lớp</h3>
        <div className="mt-2 space-y-2">
          {(data.enrollments || []).map((e) => {
            const locked = lockedEnrollments.has(e.id);
            const edit = statusEdits[e.id] ?? { status: e.status, endDate: e.endDate || "" };
            return (
              <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-200 p-3 text-sm dark:border-brand-800">
                <Link className="font-medium text-brand-700 underline dark:text-brand-300" href={`/classes/${e.classId}`}>{e.className}</Link>
                <span>Ngày bắt đầu: {e.startDate || "—"}</span>
                <span>Ngày nghỉ/bảo lưu: {e.endDate || "—"}</span>
                {locked && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900 dark:text-amber-200">Đã chuyển học phí — khóa chuyển tiếp / bảo lưu / hoàn phí</span>}
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <select
                    className="input w-36"
                    value={edit.status}
                    disabled={locked}
                    onChange={(ev) => setStatusEdits({ ...statusEdits, [e.id]: { ...edit, status: ev.target.value } })}
                    title={locked ? "Ghi danh đã chuyển/nhận học phí nên bị khóa" : ""}
                  >
                    <option>Đang học</option><option>Bảo lưu</option><option>Đã nghỉ</option><option>Chuyển lớp</option>
                  </select>
                  <input
                    className="input w-40" type="date" value={edit.endDate}
                    disabled={locked}
                    onChange={(ev) => setStatusEdits({ ...statusEdits, [e.id]: { ...edit, endDate: ev.target.value } })}
                    title="Ngày nghỉ / ngày bảo lưu — cập nhật cùng lúc với trạng thái"
                  />
                  <button className="btn-ghost px-2 py-1 text-xs" disabled={locked || !statusEdits[e.id]} onClick={() => saveEnrollmentStatus(e)}>Lưu trạng thái</button>
                </div>
              </div>
            );
          })}
          {(data.enrollments || []).length === 0 && <p className="text-sm text-stone-500">Chưa ghi danh lớp nào.</p>}
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setEnrollOpen((v) => !v)}>+ Ghi danh lớp mới</button>
        </div>
        {enrollOpen && (
          <form onSubmit={submitEnroll} className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-brand-50 p-3 dark:bg-brand-800/40">
            <div><label className="label">Lớp</label>
              <select className="input w-52" value={enrClass} onChange={(e) => setEnrClass(Number(e.target.value))}>
                <option value={0}>— Chọn lớp —</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="label">Ngày bắt đầu học *</label><input className="input w-44" type="date" value={enrStart} onChange={(e) => setEnrStart(e.target.value)} /></div>
            <div><label className="label">Trạng thái</label>
              <select className="input w-36" value={enrStatus} onChange={(e) => setEnrStatus(e.target.value)}>
                <option>Đang học</option><option>Bảo lưu</option>
              </select>
            </div>
            <button className="btn-primary">Thêm ghi danh</button>
          </form>
        )}
      </section>

      {/* Tabs học phí / điểm danh */}
      <div className="flex gap-2">
        <button className={tab === "tuition" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setTab("tuition")}>Học phí</button>
        <button className={tab === "attendance" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setTab("attendance")}>Buổi học & điểm danh</button>
      </div>

      {tab === "tuition" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="card p-4"><p className="label">Tổng cần đóng</p><p className="text-lg font-bold">{fmt(totals.due)}</p></div>
            <div className="card p-4"><p className="label">Đã đóng</p><p className="text-lg font-bold">{fmt(totals.paid)}</p></div>
            <div className="card p-4"><p className="label">Còn nợ</p><p className={`text-lg font-bold ${totals.debt > 0 ? "text-red-600" : ""}`}>{fmt(totals.debt)}</p></div>
            <div className="card p-4"><p className="label">Đóng dư (chuyển tháng sau)</p><p className="text-lg font-bold">{fmt(totals.surplus)}</p></div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => { setPayOpen((v) => !v); setEditPayId(null); }}>Thu tiền</button>
            <button className="btn-ghost" onClick={() => setDiscOpen((v) => !v)}>Giảm giá</button>
            <button className="btn-ghost" onClick={() => setRefundOpen((v) => !v)}>Hoàn phí</button>
            <button className="btn-ghost" onClick={() => { setTransferOpen((v) => !v); setEditTransferId(null); }}>Chuyển học phí</button>
            <button className="btn-ghost" onClick={() => setBulkOpen((v) => !v)}>Thêm học phí hàng loạt</button>
          </div>

          {/* Thu tiền */}
          {payOpen && (
            <form onSubmit={submitPayment} className="card space-y-3 p-4">
              <h3 className="font-semibold">{editPayId ? "Sửa khoản đóng" : "Thu tiền"}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <select className="input" value={payEnr} onChange={(e) => setPayEnr(Number(e.target.value))}>
                    {(data.enrollments || []).map((e) => <option key={e.id} value={e.id}>{e.className} ({e.status})</option>)}
                  </select>
                </div>
                <div><label className="label">Số tiền (đ) *</label><input className="input" type="number" min={1} step={1000} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></div>
                <div><label className="label">Ngày đóng</label><input className="input" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} /></div>
                <div><label className="label">Hình thức</label>
                  <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-4"><label className="label">Ghi chú</label><input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} /></div>
              </div>
              <p className="text-xs text-stone-500">Chỉ có 3 hình thức: Tiền mặt, Chuyển khoản, Thầy/Cô. Tiền phân bổ FIFO vào tháng nợ cũ nhất trước, dư chuyển tháng sau.</p>
              <button className="btn-primary">{editPayId ? "Lưu sửa" : "Ghi nhận"}</button>
            </form>
          )}

          {/* Giảm giá */}
          {discOpen && (
            <form onSubmit={submitDiscount} className="card space-y-3 p-4">
              <h3 className="font-semibold">Giảm giá</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <select className="input" value={discEnr} onChange={(e) => setDiscEnr(Number(e.target.value))}>
                    {(data.enrollments || []).map((e) => <option key={e.id} value={e.id}>{e.className}</option>)}
                  </select>
                </div>
                <div><label className="label">Loại giảm</label>
                  <select className="input" value={discKind} onChange={(e) => setDiscKind(e.target.value as "percent" | "amount")}>
                    <option value="percent">Phần trăm (%)</option><option value="amount">Số tiền cố định (đ)</option>
                  </select>
                </div>
                <div><label className="label">Giá trị *</label><input className="input" type="number" min={1} value={discValue} onChange={(e) => setDiscValue(e.target.value)} /></div>
                <div><label className="label">Lý do</label><input className="input" value={discReason} onChange={(e) => setDiscReason(e.target.value)} placeholder="vd: HS đặc biệt giảm 50% cả năm" /></div>
                <div><label className="label">Từ tháng</label><input className="input" type="month" value={discStart} onChange={(e) => setDiscStart(e.target.value)} /></div>
                <div><label className="label">Đến tháng (để trống = không giới hạn)</label><input className="input" type="month" value={discEnd} onChange={(e) => setDiscEnd(e.target.value)} /></div>
              </div>
              <button className="btn-primary">Lưu giảm giá</button>
            </form>
          )}

          {/* Hoàn phí */}
          {refundOpen && (
            <form onSubmit={submitRefund} className="card space-y-3 p-4">
              <h3 className="font-semibold">Hoàn phí</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div><label className="label">Ghi danh (lớp)</label>
                  <select className="input" value={refEnr} onChange={(e) => { setRefEnr(Number(e.target.value)); setSuggest(null); }}>
                    {(data.enrollments || []).map((e) => {
                      const locked = lockedEnrollments.has(e.id);
                      return <option key={e.id} value={e.id} disabled={locked}>{e.className}{locked ? " (đã chuyển — khóa hoàn phí)" : ""}</option>;
                    })}
                  </select>
                </div>
                <div><label className="label">Tháng hoàn</label><input className="input" type="month" value={refMonth} onChange={(e) => { setRefMonth(e.target.value); setSuggest(null); }} /></div>
                <div><label className="label">Số buổi đã dùng (để trống = tự đếm buổi đã diễn ra)</label><input className="input" type="number" min={0} value={refSessionsUsed} onChange={(e) => setRefSessionsUsed(e.target.value)} placeholder="Tự đếm" /></div>
                <div><label className="label">Ngày hoàn</label><input className="input" type="date" value={refDate} onChange={(e) => setRefDate(e.target.value)} /></div>
                <div className="sm:col-span-2 lg:col-span-4"><label className="label">Lý do</label><input className="input" value={refReason} onChange={(e) => setRefReason(e.target.value)} placeholder="Mặc định lấy theo gợi ý" /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={fetchSuggest}>Lấy gợi ý</button>
                {suggest && <button className="btn-primary">Lưu hoàn phí {fmt(suggest.amount)}</button>}
              </div>
              {suggest && (
                <div className="rounded-lg bg-brand-50 p-3 text-sm dark:bg-brand-800/40">
                  <p>Gợi ý: hoàn <strong>{fmt(suggest.amount)}</strong> ({suggest.percent}%) — tháng {refMonth}: đã đóng {fmt(suggest.monthAllocated)} / phải đóng {fmt(suggest.monthDue)}, đã dùng {suggest.sessionsUsed} buổi.</p>
                  <p className="text-stone-500">{suggest.reason}</p>
                  <p className="text-xs text-stone-500">Quy tắc: trước buổi đầu hoàn 100% tiền đã đóng của tháng; đã dùng 1–2 buổi hoàn 50% phần còn lại; từ 3 buổi trở lên không hoàn tháng đó (theo Cài đặt).</p>
                </div>
              )}
              {lockedEnrollments.has(refEnr) && <p className="text-sm text-amber-700">Ghi danh này đã chuyển/nhận học phí nên bị khóa hoàn phí.</p>}
            </form>
          )}

          {/* Chuyển học phí */}
          {transferOpen && (
            <form onSubmit={submitTransfer} className="card space-y-3 p-4">
              <h3 className="font-semibold">{editTransferId ? "Sửa khoản chuyển" : "Chuyển học phí"}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><label className="label">Ghi danh nguồn</label>
                  <select className="input" value={trSource} onChange={(e) => { setTrSource(Number(e.target.value)); setTrAmount(""); }}>
                    {(data.enrollments || []).map((e) => {
                      const locked = lockedEnrollments.has(e.id) && e.id !== (data.transfers.find((t) => t.id === editTransferId)?.sourceEnrollmentId ?? -1);
                      return <option key={e.id} value={e.id} disabled={locked}>{e.className} ({e.status}){locked ? " — đã chuyển, khóa" : ""}</option>;
                    })}
                  </select>
                  {sourceLedger && <p className="mt-1 text-xs text-stone-500">Số dư (đóng dư): {fmt(sourceLedger.surplus)} · Tổng đã đóng: {fmt(sourceLedger.totalPaid)} · Còn nợ: {fmt(sourceLedger.totalDebt)}</p>}
                </div>
                <div><label className="label">Số tiền chuyển (đ) *</label><input className="input" type="number" min={1} step={1000} value={trAmount} onChange={(e) => setTrAmount(e.target.value)} placeholder={sourceLedger ? String(sourceLedger.surplus || sourceLedger.totalPaid) : ""} />
                  <p className="mt-1 text-xs text-stone-500">Điền sẵn số dư; sửa được; phải &gt; 0 và ≤ tổng đã đóng của ghi danh nguồn.</p>
                </div>
                <div><label className="label">Ngày chuyển</label><input className="input" type="date" value={trDate} onChange={(e) => setTrDate(e.target.value)} /></div>
                <div><label className="label">Chuyển tới</label>
                  <select className="input" value={trTargetType} onChange={(e) => setTrTargetType(e.target.value as "class" | "student")}>
                    <option value="class">Lớp khác của cùng học sinh</option>
                    <option value="student">Chuyển quyền cho học sinh khác</option>
                  </select>
                </div>
                {trTargetType === "class" ? (
                  <div><label className="label">Lớp nhận</label>
                    <select className="input" value={trTargetClass} onChange={(e) => setTrTargetClass(Number(e.target.value))}>
                      <option value={0}>— Chọn lớp —</option>
                      {classes.filter((c) => !(data.enrollments || []).some((e) => e.classId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <p className="mt-1 text-xs text-stone-500">Lớp nhận đắt hơn → thu thêm chênh lệch; rẻ hơn → không hoàn.</p>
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
                      <select className="input" value={trTargetStudentId} onChange={(e) => { setTrTargetStudentId(Number(e.target.value)); setTrTargetEnrollment(0); }}>
                        <option value={0}>— Chọn học sinh —</option>
                        {trTargetStudents.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                      </select>
                      <select className="input mt-2" value={trTargetEnrollment} onChange={(e) => setTrTargetEnrollment(Number(e.target.value))}>
                        <option value={0}>— Chọn lớp nhận —</option>
                        {(trTargetStudents.find((s) => s.id === trTargetStudentId)?.enrollments || []).map((e) => <option key={e.id} value={e.id}>{e.className}</option>)}
                      </select>
                    </div>
                  </>
                )}
                <div className="sm:col-span-2 lg:col-span-3"><label className="label">Ghi chú</label><input className="input" value={trNote} onChange={(e) => setTrNote(e.target.value)} /></div>
              </div>
              <p className="rounded-lg bg-brand-50 p-3 text-xs text-stone-600 dark:bg-brand-800/40 dark:text-stone-300">
                Hạch toán: chuyển đi làm giảm tổng đã đóng và tăng còn nợ của ghi danh nguồn đúng số tiền; bên nhận tăng tổng đã đóng.
                Chuyển sang lớp khác: ghi danh cũ → “Chuyển lớp” + ngày kết thúc, tạo ghi danh mới. Chỉ chuyển một lần — ghi danh đã chuyển đi/đã nhận thì khóa chuyển tiếp, bảo lưu và hoàn phí.
              </p>
              <button className="btn-primary">{editTransferId ? "Lưu sửa khoản chuyển" : "Chuyển học phí"}</button>
            </form>
          )}

          {/* Thêm học phí hàng loạt */}
          {bulkOpen && (
            <form onSubmit={submitBulk} className="card space-y-3 p-4">
              <h3 className="font-semibold">Thêm học phí hàng loạt</h3>
              <p className="text-xs text-stone-500">Mỗi dòng một khoản, đúng dạng: <code>Họ tên; Tên lớp; Số tiền; Hình thức; Ghi chú</code> — Hình thức chỉ: Tiền mặt / Chuyển khoản / Thầy/Cô.</p>
              <textarea className="input min-h-[120px] font-mono" value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Nguyễn Văn A; Toán 11B; 1500000; Tiền mặt; Đóng tháng 12\nTrần Thị B; Văn 9 (1); 1200000; Chuyển khoản;"} />
              <button className="btn-primary">Thêm hàng loạt</button>
              {bulkResult && <p className="text-sm text-green-700 dark:text-green-400">{bulkResult}</p>}
            </form>
          )}

          {/* Sổ học phí theo ghi danh */}
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Sổ học phí theo lớp</h3>
            {(data.enrollments || []).map((e) => {
              const l = enrLedger(e);
              return (
                <div key={e.id} className="mb-4">
                  <p className="mb-1 text-sm font-medium">{e.className} — {e.status} · Cần đóng {fmt(l.totalDue)} · Đã đóng {fmt(l.totalPaid)} · Còn nợ {fmt(l.totalDebt)} · Dư {fmt(l.surplus)}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse">
                      <thead><tr><th className="th">Tháng</th><th className="th text-right">Buổi</th><th className="th text-right">Giá/buổi</th><th className="th text-right">Phải đóng</th><th className="th text-right">Giảm giá</th><th className="th text-right">Đã phân bổ</th><th className="th text-right">Còn nợ</th></tr></thead>
                      <tbody>
                        {l.months.map((m) => (
                          <tr key={m.month}>
                            <td className="td">{m.month}</td>
                            <td className="td text-right">{m.sessions}</td>
                            <td className="td text-right">{fmt(m.pricePerSession)}</td>
                            <td className="td text-right">{fmt(m.due)}</td>
                            <td className="td text-right">{fmt(m.discount)}</td>
                            <td className="td text-right">{fmt(m.allocated)}</td>
                            <td className="td text-right">{fmt(m.debt)}</td>
                          </tr>
                        ))}
                        {l.months.length === 0 && <tr><td className="td text-center text-stone-500" colSpan={7}>Chưa có tháng nào (ghi danh thiếu ngày bắt đầu thì tính 0 buổi ở mọi nơi).</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Lịch sử đóng tiền */}
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Lịch sử đóng tiền</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse">
                <thead><tr><th className="th">Ngày</th><th className="th">Lớp</th><th className="th text-right">Số tiền</th><th className="th">Hình thức</th><th className="th">Ghi chú</th><th className="th"></th></tr></thead>
                <tbody>
                  {(data.payments || []).map((p) => (
                    <tr key={p.id}>
                      <td className="td">{p.date}</td>
                      <td className="td">{p.className}</td>
                      <td className="td text-right">{fmt(p.amount)}</td>
                      <td className="td">{p.method}</td>
                      <td className="td">{p.note || "—"}</td>
                      <td className="td whitespace-nowrap">
                        <button className="mr-2 text-brand-700 underline dark:text-brand-300" onClick={() => { setEditPayId(p.id); setPayEnr(p.enrollmentId); setPayAmount(String(p.amount)); setPayDate(p.date); setPayMethod(p.method); setPayNote(p.note || ""); setPayOpen(true); }}>Sửa</button>
                        <button className="text-red-600 underline" onClick={() => deletePayment(p.id)}>Xóa</button>
                      </td>
                    </tr>
                  ))}
                  {(data.payments || []).length === 0 && <tr><td className="td text-center text-stone-500" colSpan={6}>Chưa có khoản đóng nào.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          {/* Giảm giá */}
          {discounts.length > 0 && (
            <section className="card p-4">
              <h3 className="mb-2 font-semibold">Giảm giá đang áp dụng</h3>
              <ul className="space-y-1 text-sm">
                {discounts.map((d) => {
                  const enr = (data.enrollments || []).find((e) => e.id === d.enrollmentId);
                  return (
                    <li key={d.id} className="flex flex-wrap items-center gap-2">
                      <span>{enr?.className}: {d.kind === "percent" ? `${d.value}%` : fmt(d.value)} — {d.reason || "—"} ({d.startMonth}{d.endMonth ? ` → ${d.endMonth}` : " → …"})</span>
                      <button className="text-red-600 underline" onClick={async () => { if (!confirm("Xóa giảm giá này?")) return; await api(`/api/discounts/${d.id}`, { method: "DELETE" }); await load(); }}>Xóa</button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Hoàn phí */}
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Hoàn phí</h3>
            {(data.refunds || []).length === 0 ? (
              <p className="text-sm text-stone-500">Chưa có khoản hoàn phí nào.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {(data.refunds || []).map((r) => (
                  <li key={r.id}>{r.date} · Tháng {r.month} · {fmt(r.amount)} · {r.reason || ""} {r.sessionsUsed != null ? `(đã dùng ${r.sessionsUsed} buổi)` : ""}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Chuyển học phí */}
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">Chuyển học phí</h3>
            {(data.transfers || []).length === 0 ? (
              <p className="text-sm text-stone-500">Chưa có khoản chuyển nào.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(data.transfers || []).map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2">
                    <span>{t.date} · {fmt(t.amount)} · {t.sourceClassName || "Nguồn"} → {t.targetStudentName ? `${t.targetStudentName} — ` : ""}{t.targetClassName || "Lớp nhận"}{t.note ? ` · ${t.note}` : ""}</span>
                    <button className="text-brand-700 underline dark:text-brand-300" onClick={() => {
                      setEditTransferId(t.id); setTrSource(t.sourceEnrollmentId); setTrAmount(String(t.amount));
                      setTrDate(t.date); setTrNote(t.note || ""); setTransferOpen(true);
                    }}>Sửa</button>
                    <button className="text-red-600 underline" onClick={() => deleteTransfer(t)}>Xóa (hoàn tác 2 bên)</button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-stone-500">Xóa khoản chuyển sẽ hoàn tác cả 2 bên và khôi phục trạng thái ghi danh nguồn. Nếu bên nhận đã dùng một phần tiền, hệ thống hiện cảnh báo kèm số tiền đã dùng.</p>
          </section>
        </div>
      )}

      {tab === "attendance" && (
        <section className="card p-4">
          <h3 className="mb-2 font-semibold">Buổi học & điểm danh</h3>
          <p className="mb-3 text-xs text-stone-500">Chỉ liệt kê buổi từ ngày bắt đầu học của học sinh. Vắng có phép/không phép vẫn tính tiền buổi đó; chỉ buổi trung tâm hủy/lễ mới không tính tiền.</p>
          {(data.attendance || []).length === 0 ? (
            <p className="text-sm text-stone-500">Chưa có buổi học nào được ghi nhận.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse">
                <thead><tr><th className="th">Ngày</th><th className="th">Lớp</th><th className="th">Điểm danh</th></tr></thead>
                <tbody>
                  {[...(data.attendance || [])].sort((a, b) => b.date.localeCompare(a.date)).map((a, i) => (
                    <tr key={`${a.date}-${a.className}-${i}`}>
                      <td className="td">{a.date}</td>
                      <td className="td">{a.className}</td>
                      <td className="td">{ATT_LABEL[a.status] || a.status || "Chưa điểm danh"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
