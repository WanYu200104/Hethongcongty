import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthOf, addMonths, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { buildLedger, createLedgerContext, generateSessions, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

function curMonth(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  const throughMonth = new URL(req.url).searchParams.get("throughMonth") ?? curMonth();
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      enrollments: {
        include: {
          class: { select: { id: true, name: true, type: true, defaultTuitionPerSession: true, slots: true } },
          payments: { select: { id: true, enrollmentId: true, amount: true, date: true, method: true, note: true, invoiceIssued: true }, orderBy: { date: "asc" } },
          refunds: { select: { id: true, enrollmentId: true, month: true, amount: true, date: true, reason: true, sessionsUsed: true }, orderBy: { date: "asc" } },
          discounts: { select: { id: true, enrollmentId: true, kind: true, value: true, reason: true, startMonth: true, endMonth: true } },
          transfersOut: true,
          transfersIn: true,
          attendance: { select: { date: true, status: true }, orderBy: { date: "asc" } },
        },
      },
    },
  });
  if (!student) return fail("Không tìm thấy học sinh", 404);

  const ctx = createLedgerContext();
  // Tra cứu phía bên kia của các khoản chuyển (học sinh/lớp nguồn và đích).
  const allEnrollments = await prisma.enrollment.findMany({
    select: { id: true, studentId: true, classId: true, startDate: true, endDate: true, status: true, class: { select: { id: true, name: true, defaultTuitionPerSession: true, slots: true } } },
  });
  const enrollmentById = new Map(allEnrollments.map((x) => [x.id, x]));
  const allStudents = await prisma.student.findMany({ select: { id: true, name: true } });
  const studentNameOf = (sid: number) => allStudents.find((s) => s.id === sid)?.name ?? "";
  const targetBalanceCache = new Map<number, number>();
  const targetUsedAmount = async (t: { targetEnrollmentId: number | null; amount: number }): Promise<number> => {
    if (!t.targetEnrollmentId) return 0;
    const target = enrollmentById.get(t.targetEnrollmentId);
    if (!target) return 0;
    let bal = targetBalanceCache.get(target.id);
    if (bal == null) {
      const lg = await buildLedger(target as never, undefined, ctx);
      bal = lg.totalPaid - lg.totalDue;
      targetBalanceCache.set(target.id, bal);
    }
    return Math.max(0, t.amount - Math.max(0, bal));
  };

  const enrollments = await mapLimit(student.enrollments, LEDGER_CONCURRENCY, async (enr) => {
    // Các tháng của sổ: từ tháng bắt đầu (hoặc tháng có tiền đầu tiên) tới throughMonth.
    const startMonth = enr.startDate ? monthOf(fmtDate(enr.startDate)!) : null;
    const moneyMonths = [
      ...enr.payments.map((p) => monthOf(fmtDate(p.date)!)),
      ...enr.refunds.map((r) => monthOf(fmtDate(r.date)!)),
      ...enr.transfersOut.map((t) => monthOf(fmtDate(t.date)!)),
      ...enr.transfersIn.map((t) => monthOf(fmtDate(t.date)!)),
    ].filter((m) => m <= throughMonth);
    let firstMonth = startMonth ?? (moneyMonths.length ? moneyMonths.reduce((a, b) => (a < b ? a : b)) : throughMonth);
    if (firstMonth > throughMonth) firstMonth = throughMonth;
    const months: string[] = [];
    let cur = firstMonth;
    while (cur <= throughMonth) {
      months.push(cur);
      cur = addMonths(cur, 1);
    }
    const ledger = await buildLedger(enr as never, months, ctx);
    const totalRefunded = enr.refunds.reduce((s, r) => s + r.amount, 0);
    const totalTransferredOut = enr.transfersOut.reduce((s, t) => s + t.amount, 0);
    const totalTransferredIn = enr.transfersIn.reduce((s, t) => s + t.amount, 0);
    // Gốc: Đã đóng = tiền đóng − chuyển đi + chuyển đến (chưa trừ hoàn);
    // balance = Đã đóng − Đã hoàn − Phải đóng.
    const totalPaid = ledger.totalPaid + totalRefunded;
    const balance = totalPaid - totalRefunded - ledger.totalDue;

    // Buổi học & điểm danh: buổi tính tiền + buổi lễ trong khoảng ghi danh.
    const myAtt = new Map(enr.attendance.map((a) => [fmtDate(a.date)!, a.status]));
    const sessions: {
      date: string; startTime: string; endTime: string; online: boolean;
      cancelledByHoliday: boolean; isMakeup: boolean; attendance: string; attendanceNote: string;
    }[] = [];
    const startStr = fmtDate(enr.startDate);
    const endStr = fmtDate(enr.endDate);
    for (const m of months) {
      const all = await generateSessions(enr.class, m, undefined, ctx);
      for (const s of all) {
        if (startStr && s.date < startStr) continue;
        if (endStr && s.date > endStr) continue;
        if (s.isCancelled && !s.isHoliday) continue;
        sessions.push({
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          online: s.isOnline,
          cancelledByHoliday: s.isHoliday,
          isMakeup: s.overrideKinds.includes("makeup"),
          attendance: myAtt.get(s.date) ?? "",
          attendanceNote: "",
        });
      }
    }
    sessions.sort((a, b) => a.date.localeCompare(b.date));

    const transfersOut = [];
    for (const t of [...enr.transfersOut].sort((a, b) => fmtDate(a.date)!.localeCompare(fmtDate(b.date)!) || a.id - b.id)) {
      const target = t.targetEnrollmentId ? enrollmentById.get(t.targetEnrollmentId) : undefined;
      transfersOut.push({
        id: t.id,
        date: fmtDate(t.date),
        amount: t.amount,
        kind: t.targetType,
        note: t.note ?? "",
        toEnrollmentId: t.targetEnrollmentId ?? 0,
        toStudentId: target?.studentId ?? t.targetStudentId ?? 0,
        toStudentName: target ? studentNameOf(target.studentId) : "",
        toClassId: target?.classId ?? t.targetClassId ?? 0,
        toClassName: target ? target.class.name : "",
        targetUsedAmount: await targetUsedAmount(t),
      });
    }
    const transfersIn = enr.transfersIn
      .sort((a, b) => fmtDate(a.date)!.localeCompare(fmtDate(b.date)!) || a.id - b.id)
      .map((t) => {
        const source = enrollmentById.get(t.sourceEnrollmentId);
        return {
          id: t.id,
          date: fmtDate(t.date),
          amount: t.amount,
          kind: t.targetType,
          note: t.note ?? "",
          fromEnrollmentId: t.sourceEnrollmentId,
          fromStudentId: source?.studentId ?? 0,
          fromStudentName: source ? studentNameOf(source.studentId) : "",
          fromClassId: source?.classId ?? 0,
          fromClassName: source ? source.class.name : "",
        };
      });

    return {
      id: enr.id,
      classId: enr.classId,
      className: enr.class.name,
      classType: enr.class.type,
      status: enr.status,
      startDate: fmtDate(enr.startDate),
      endDate: fmtDate(enr.endDate),
      reservedFrom: fmtDate(enr.reservedFrom),
      note: enr.note ?? "",
      months: ledger.months,
      totalDue: ledger.totalDue,
      totalPaid,
      totalRefunded,
      totalTransferredOut,
      totalTransferredIn,
      hasTransferOut: totalTransferredOut > 0,
      hasTransferIn: totalTransferredIn > 0,
      balance,
      transfersOut,
      transfersIn,
      payments: enr.payments.map((p) => ({
        id: p.id,
        date: fmtDate(p.date),
        amount: p.amount,
        method: p.method,
        note: p.note ?? "",
        invoiceIssued: p.invoiceIssued,
      })),
      refunds: enr.refunds.map((r) => ({
        id: r.id,
        date: fmtDate(r.date),
        amount: r.amount,
        note: r.reason ?? "",
      })),
      discounts: enr.discounts.map((d) => ({
        id: d.id,
        kind: d.kind,
        value: d.value,
        fromMonth: d.startMonth,
        toMonth: d.endMonth ?? "",
        reason: d.reason ?? "",
      })),
      sessions,
    };
  });

  return ok({
    id: student.id,
    code: student.code,
    name: student.name,
    school: student.school ?? "",
    phone: student.phone ?? "",
    parentName: student.parentName ?? "",
    parentPhone: student.parentPhone ?? "",
    address: student.address ?? "",
    status: student.status,
    note: student.note ?? "",
    enrollments,
  });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    name?: string;
    code?: string;
    school?: string;
    phone?: string;
    parentName?: string;
    parentPhone?: string;
    address?: string;
    note?: string;
    status?: string;
  }>(req);
  // Mã HS sửa được nhưng không được trùng học sinh khác (gốc: savestudent).
  if (body.code !== undefined && body.code.trim()) {
    const dup = await prisma.student.findFirst({ where: { code: body.code.trim(), id: { not: id } } });
    if (dup) return fail(`Mã học sinh ${body.code.trim()} đã được dùng cho học sinh khác`, 400);
  }
  const student = await prisma.student.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.code !== undefined ? { code: body.code.trim() || undefined } : {}),
      ...(body.school !== undefined ? { school: body.school || null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
      ...(body.parentName !== undefined ? { parentName: body.parentName || null } : {}),
      ...(body.parentPhone !== undefined ? { parentPhone: body.parentPhone || null } : {}),
      ...(body.address !== undefined ? { address: body.address || null } : {}),
      ...(body.note !== undefined ? { note: body.note || null } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
    },
  }).catch(() => null);
  if (!student) return fail("Không tìm thấy học sinh", 404);
  await logAudit(auth.user.id, "update-student", { id });
  return ok({ id: student.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const count = await prisma.enrollment.count({ where: { studentId: id } });
  if (count > 0) return fail("Học sinh còn ghi danh, không thể xóa", 400);
  await prisma.student.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-student", { id });
  return ok({ deleted: true });
}
