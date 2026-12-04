import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthList, monthOf, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { PAYMENT_METHODS } from "@/lib/constants";
import { bustReadCache, getCached } from "@/lib/cache";
import { buildLedger, createLedgerContext, LEDGER_CONCURRENCY, mapLimit } from "@/lib/ledger";
import { computePeriods } from "@/lib/payment-period";

export const dynamic = "force-dynamic";

/* Thứ tự hình thức như hệ gốc (PAYMENT_METHODS phía máy chủ gốc). */
const METHODS_ORIGINAL_ORDER = ["Chuyển khoản", "Thầy/Cô", "Tiền mặt"];
/* Thứ trong tuần theo quy ước JS getUTCDay (0 = Chủ nhật) — cùng quy ước
   generateSessions dùng để sinh buổi học. */
const WEEKDAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

export type PaymentStatRow = {
  id: number;
  studentId: number;
  studentName: string;
  classId: number;
  className: string;
  classType: string;
  studySchedule: string;
  teacherIds: number[];
  teacherName: string;
  date: string;
  period: string;
  amount: number;
  method: string;
  note: string;
  month: number;
  year: number;
  quarter: number;
};

export type PaymentsListData = {
  rows: PaymentStatRow[];
  classes: { id: number; name: string }[];
  teachers: { id: number; name: string }[];
  methods: string[];
  totalAmount: number;
};

/* Toàn bộ khoản đóng học phí dạng cơ sở dữ liệu, như listpaymentstats của hệ
   gốc: học sinh, lớp, ngày học, giáo viên, ngày đóng, kỳ đóng theo phân bổ
   FIFO, số tiền, hình thức, loại hình, tháng/năm/quý suy ra từ ngày đóng.
   Kỳ đóng tính từ sổ học phí (lib/ledger.ts, không đổi) của từng ghi danh:
   dues từng tháng + vòng phân bổ FIFO của hệ gốc (lib/payment-period.ts).
   Kết quả đầy đủ được cache 60s (bustReadCache ở mọi mutation) rồi lọc theo
   query ở dưới — kỳ đóng luôn tính trên toàn bộ ghi danh, không phụ thuộc
   bộ lọc. */
async function loadPaymentsList(): Promise<PaymentsListData> {
  const [classes, classTeachers, enrollments, payments] = await Promise.all([
    prisma.class.findMany({
      select: {
        id: true,
        name: true,
        type: true,
        defaultTuitionPerSession: true,
        slots: { select: { id: true, weekday: true, startTime: true, endTime: true, roomId: true, price: true } },
      },
      orderBy: { id: "asc" },
    }),
    prisma.classTeacher.findMany({
      select: { classId: true, staffId: true, role: true, staff: { select: { name: true } } },
      orderBy: { id: "asc" },
    }),
    prisma.enrollment.findMany({
      select: {
        id: true,
        studentId: true,
        classId: true,
        startDate: true,
        endDate: true,
        status: true,
        student: { select: { name: true } },
        payments: { select: { id: true, date: true, amount: true }, orderBy: [{ date: "asc" }, { id: "asc" }] },
        refunds: { select: { id: true, date: true, amount: true }, orderBy: [{ date: "asc" }, { id: "asc" }] },
      },
    }),
    prisma.payment.findMany({
      select: { id: true, enrollmentId: true, amount: true, date: true, method: true, note: true },
    }),
  ]);

  const classById = new Map(classes.map((c) => [c.id, c]));
  const enrollmentById = new Map(enrollments.map((e) => [e.id, e]));

  // Giáo viên chính của lớp (không tính Trợ giảng), như hệ gốc; slot trong
  // schema mới không có teacherId nên không có đường fallback như hệ gốc.
  const teachersByClass = new Map<number, { ids: number[]; name: string }>();
  for (const c of classes) {
    const mains = classTeachers.filter((t) => t.classId === c.id && t.role !== "Trợ giảng");
    teachersByClass.set(c.id, {
      ids: mains.map((t) => t.staffId),
      name: mains.map((t) => t.staff.name).filter(Boolean).join(", "),
    });
  }
  // Ngày học: "Thứ 4 17:30–20:00", gộp trùng theo thứ + giờ, nối bằng "; ".
  const scheduleByClass = new Map<number, string>();
  for (const c of classes) {
    const seen = new Set<string>();
    const parts: string[] = [];
    for (const s of c.slots) {
      const key = `${s.weekday}|${s.startTime}|${s.endTime}`;
      if (seen.has(key)) continue;
      seen.add(key);
      parts.push(`${WEEKDAYS[s.weekday] ?? ""} ${s.startTime}–${s.endTime}`.trim());
    }
    scheduleByClass.set(c.id, parts.join("; "));
  }

  // Chân trời sổ sách như hệ gốc: tháng hiện tại, nhưng ít nhất tới tháng
  // của khoản đóng / ngày bắt đầu ghi danh muộn nhất.
  const now = new Date();
  let throughMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  for (const p of payments) {
    const m = monthOf(fmtDate(p.date) ?? "");
    if (m > throughMonth) throughMonth = m;
  }
  for (const e of enrollments) {
    if (e.startDate) {
      const m = monthOf(fmtDate(e.startDate) ?? "");
      if (m > throughMonth) throughMonth = m;
    }
  }

  // Kỳ đóng từng khoản: dues từng tháng của ghi danh (từ buildLedger) +
  // vòng phân bổ FIFO của hệ gốc. Các ghi danh tính song song có giới hạn,
  // dùng chung LedgerContext như /api/payment-stats.
  const ctx = createLedgerContext();
  const periodByPaymentId = new Map<number, string>();
  await mapLimit(
    enrollments.filter((e) => e.payments.length > 0),
    LEDGER_CONCURRENCY,
    async (enr) => {
      const cls = classById.get(enr.classId);
      if (!cls) return;
      const startStr = fmtDate(enr.startDate);
      const firstPayMonth =
        enr.payments.length > 0 ? monthOf(fmtDate(enr.payments[0]!.date) ?? "") : throughMonth;
      const fromMonth = startStr ? monthOf(startStr) : firstPayMonth;
      const ledger = await buildLedger(
        { ...enr, class: cls } as never,
        monthList(fromMonth, throughMonth),
        ctx,
      );
      const dues = ledger.months
        .filter((m) => m.due > 0)
        .map((m) => ({ month: m.month, remaining: m.due }));
      const periods = computePeriods(
        dues,
        enr.payments.map((p) => ({ id: p.id, date: fmtDate(p.date) ?? "", amount: p.amount })),
        enr.refunds.map((r) => ({ id: r.id, date: fmtDate(r.date) ?? "", amount: r.amount })),
      );
      for (const [id, period] of periods) periodByPaymentId.set(id, period);
    },
  );

  const rows = payments
    .map((p) => {
      const e = enrollmentById.get(p.enrollmentId);
      if (!e) return null;
      const cls = classById.get(e.classId);
      const teacher = teachersByClass.get(e.classId) ?? { ids: [], name: "" };
      const dateStr = fmtDate(p.date) ?? "";
      const [y = 1970, m = 1] = dateStr.split("-").map(Number);
      return {
        id: p.id,
        studentId: e.studentId,
        studentName: e.student.name,
        classId: e.classId,
        className: cls?.name ?? "",
        classType: cls?.type ?? "",
        studySchedule: scheduleByClass.get(e.classId) ?? "",
        teacherIds: teacher.ids,
        teacherName: teacher.name,
        date: dateStr,
        period: periodByPaymentId.get(p.id) ?? "",
        amount: p.amount,
        method: p.method,
        note: p.note ?? "",
        month: m,
        year: y,
        quarter: Math.floor((m - 1) / 3) + 1,
      } satisfies PaymentStatRow;
    })
    .filter((r): r is PaymentStatRow => r !== null)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const teacherOptions = new Map<number, string>();
  for (const t of classTeachers) {
    if (t.role === "Trợ giảng") continue;
    if (t.staff.name) teacherOptions.set(t.staffId, t.staff.name);
  }
  return {
    rows,
    classes: classes.map((c) => ({ id: c.id, name: c.name })),
    teachers: [...teacherOptions.entries()].map(([id, name]) => ({ id, name })),
    methods: [...METHODS_ORIGINAL_ORDER],
    totalAmount: rows.reduce((s, r) => s + r.amount, 0),
  };
}

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const classId = url.searchParams.get("classId");
  const methods = url.searchParams
    .getAll("method")
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter(Boolean);
  const teacherId = url.searchParams.get("teacherId");
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  // Tham số cũ: lọc theo tháng đóng (giữ tương thích với client cũ).
  const month = url.searchParams.get("month");
  const data = await getCached("payments:list", loadPaymentsList);
  const rows = data.rows.filter((r) => {
    if (from && r.date < from) return false;
    if (to && r.date > to) return false;
    if (month && !r.date.startsWith(month)) return false;
    if (classId && r.classId !== Number(classId)) return false;
    if (methods.length > 0 && !methods.includes(r.method)) return false;
    if (teacherId && !r.teacherIds.includes(Number(teacherId))) return false;
    if (q && !r.studentName.toLowerCase().includes(q)) return false;
    return true;
  });
  return ok({ ...data, rows });
}

export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    enrollmentId?: number;
    amount?: number;
    date?: string;
    method?: string;
    note?: string;
    invoiceIssued?: boolean;
  }>(req);
  if (!body.enrollmentId || !body.amount || !body.date) return fail("Thiếu ghi danh/số tiền/ngày", 400);
  if (!PAYMENT_METHODS.includes(body.method as never)) {
    return fail("Hình thức đóng chỉ được là Tiền mặt, Chuyển khoản hoặc Thầy/Cô", 400);
  }
  const enr = await prisma.enrollment.findUnique({ where: { id: Number(body.enrollmentId) } });
  if (!enr) return fail("Không tìm thấy ghi danh", 404);
  const payment = await prisma.payment.create({
    data: {
      enrollmentId: enr.id,
      amount: Math.round(Number(body.amount)),
      date: parseDate(body.date)!,
      method: body.method!,
      note: body.note ?? null,
      invoiceIssued: !!body.invoiceIssued,
    },
  });
  await logAudit(auth.user.id, "create-payment", { id: payment.id, enrollmentId: enr.id, amount: payment.amount });
  return ok({ id: payment.id }, 201);
}
