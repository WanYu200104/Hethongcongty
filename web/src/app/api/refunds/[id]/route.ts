import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{ month?: string; amount?: number; date?: string; reason?: string; sessionsUsed?: number }>(req);
  const existing = await prisma.refund.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy khoản hoàn phí", 404);
  const refund = await prisma.refund.update({
    where: { id },
    data: {
      month: body.month ?? existing.month,
      amount: body.amount !== undefined ? Math.round(Number(body.amount)) : existing.amount,
      date: body.date ? parseDate(body.date)! : existing.date,
      reason: body.reason !== undefined ? body.reason || null : existing.reason,
      sessionsUsed: body.sessionsUsed !== undefined ? Number(body.sessionsUsed) : existing.sessionsUsed,
    },
  });
  await logAudit(auth.user.id, "update-refund", { id, amount: refund.amount });
  return ok({ id: refund.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  await prisma.refund.delete({ where: { id: Number(params.id) } }).catch(() => null);
  await logAudit(auth.user.id, "delete-refund", { id: Number(params.id) });
  return ok({ deleted: true });
}
