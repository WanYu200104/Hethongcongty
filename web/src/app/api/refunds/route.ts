import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { hasTransfer } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const enrollmentId = url.searchParams.get("enrollmentId");
  const rows = await prisma.refund.findMany({
    where: enrollmentId ? { enrollmentId: Number(enrollmentId) } : {},
    include: { enrollment: { include: { class: true } } },
    orderBy: { date: "asc" },
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      enrollmentId: r.enrollmentId,
      className: r.enrollment.class.name,
      month: r.month,
      amount: r.amount,
      date: fmtDate(r.date),
      reason: r.reason ?? "",
      sessionsUsed: r.sessionsUsed,
    }))
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    enrollmentId?: number;
    month?: string;
    amount?: number;
    date?: string;
    reason?: string;
    sessionsUsed?: number;
  }>(req);
  if (!body.enrollmentId || !body.month || body.amount == null || !body.date) {
    return fail("Thiếu ghi danh/tháng/số tiền/ngày", 400);
  }
  if (await hasTransfer(Number(body.enrollmentId))) {
    return fail("Ghi danh đã chuyển học phí nên không được hoàn phí", 400);
  }
  const refund = await prisma.refund.create({
    data: {
      enrollmentId: Number(body.enrollmentId),
      month: body.month,
      amount: Math.round(Number(body.amount)),
      date: parseDate(body.date)!,
      reason: body.reason ?? null,
      sessionsUsed: Number(body.sessionsUsed ?? 0),
    },
  });
  await logAudit(auth.user.id, "create-refund", { id: refund.id, enrollmentId: refund.enrollmentId, amount: refund.amount });
  return ok({ id: refund.id }, 201);
}
