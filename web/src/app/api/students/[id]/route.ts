import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, readBody, requireAuth } from "@/lib/auth";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      enrollments: {
        include: {
          class: { select: { id: true, name: true, defaultTuitionPerSession: true, slots: true } },
          payments: { select: { id: true, enrollmentId: true, amount: true, date: true, method: true, note: true }, orderBy: { date: "asc" } },
          refunds: { select: { id: true, enrollmentId: true, month: true, amount: true, date: true, reason: true, sessionsUsed: true }, orderBy: { date: "asc" } },
          transfersOut: true,
          transfersIn: true,
          attendance: { select: { date: true, status: true }, orderBy: { date: "asc" } },
        },
      },
    },
  });
  if (!student) return fail("Không tìm thấy học sinh", 404);

  // Tối ưu tốc độ: các ghi danh độc lập nên tính sổ song song có giới hạn,
  // dùng chung LedgerContext để khỏi truy vấn trùng buổi học / giá tháng.
  // mapLimit giữ đúng thứ tự ghi danh; mọi con số giữ nguyên.
  const ctx = createLedgerContext();
  const ledgers = await mapLimit(student.enrollments, LEDGER_CONCURRENCY, (enr) =>
    buildLedger(enr as never, undefined, ctx)
  );
  const enrollments = student.enrollments.map((enr, i) => ({
    id: enr.id,
    classId: enr.classId,
    className: enr.class.name,
    status: enr.status,
    startDate: fmtDate(enr.startDate),
    endDate: fmtDate(enr.endDate),
    note: enr.note ?? "",
    ledger: ledgers[i],
  }));
  const payments = student.enrollments.flatMap((e) =>
    e.payments.map((p) => ({
      id: p.id,
      enrollmentId: p.enrollmentId,
      className: e.class.name,
      amount: p.amount,
      date: fmtDate(p.date),
      method: p.method,
      note: p.note ?? "",
    }))
  );
  const refunds = student.enrollments.flatMap((e) =>
    e.refunds.map((r) => ({
      id: r.id,
      enrollmentId: r.enrollmentId,
      className: e.class.name,
      month: r.month,
      amount: r.amount,
      date: fmtDate(r.date),
      reason: r.reason ?? "",
      sessionsUsed: r.sessionsUsed,
    }))
  );
  const transfers = student.enrollments.flatMap((e) => [
    ...e.transfersOut.map((t) => ({ ...t, date: fmtDate(t.date), direction: "out" as const, className: e.class.name })),
    ...e.transfersIn.map((t) => ({ ...t, date: fmtDate(t.date), direction: "in" as const, className: e.class.name })),
  ]);
  const attendance = student.enrollments.flatMap((e) =>
    e.attendance.map((a) => ({ date: fmtDate(a.date), className: e.class.name, status: a.status }))
  );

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
    enrollments,
    payments,
    refunds,
    transfers,
    attendance,
  });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    name?: string;
    school?: string;
    phone?: string;
    parentName?: string;
    parentPhone?: string;
    address?: string;
    status?: string;
  }>(req);
  // Full record: thiếu field coi như giữ nguyên (route students không blank như
  // savestudent cũ — nhưng PUT enrollment thì bắt buộc đủ field, xem enrollments).
  const student = await prisma.student.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.school !== undefined ? { school: body.school || null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
      ...(body.parentName !== undefined ? { parentName: body.parentName || null } : {}),
      ...(body.parentPhone !== undefined ? { parentPhone: body.parentPhone || null } : {}),
      ...(body.address !== undefined ? { address: body.address || null } : {}),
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
