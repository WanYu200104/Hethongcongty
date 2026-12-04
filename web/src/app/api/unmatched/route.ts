import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Khoản đóng chưa khớp học sinh (gốc: listunmatched / resolveunmatched /
// deleteunmatched — mục này hiện ở cuối trang Lớp học).
export async function GET() {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const rows = await prisma.unmatchedPayment.findMany({ orderBy: { id: "asc" } });
  return ok({
    items: rows.map((r) => ({
      id: r.id,
      studentName: r.studentName,
      className: r.className,
      date: fmtDate(r.date),
      amount: r.amount,
      method: r.method,
      note: r.note,
      resolved: r.resolved,
    })),
  });
}

export async function POST(req: Request) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ id?: number; enrollmentId?: number }>(req);
  if (!body.id || !body.enrollmentId) return fail("Thiếu khoản đóng hoặc ghi danh", 400);
  const item = await prisma.unmatchedPayment.findUnique({ where: { id: Number(body.id) } });
  if (!item) return fail("Không tìm thấy khoản đóng", 404);
  const enrollment = await prisma.enrollment.findUnique({ where: { id: Number(body.enrollmentId) } });
  if (!enrollment) return fail("Không tìm thấy ghi danh", 404);
  await prisma.$transaction(async (tx) => {
    await tx.payment.create({
      data: {
        enrollmentId: enrollment.id,
        date: item.date,
        amount: item.amount,
        method: item.method || "Chuyển khoản",
        note: item.note ?? null,
      },
    });
    await tx.unmatchedPayment.update({
      where: { id: item.id },
      data: { resolved: true },
    });
  });
  await logAudit(auth.user.id, "resolve-unmatched", { id: item.id, enrollmentId: enrollment.id });
  return ok({ ok: true });
}
