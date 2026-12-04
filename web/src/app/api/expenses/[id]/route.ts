import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{ month?: string; name?: string; amount?: number; note?: string }>(req);
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy chi phí", 404);
  const expense = await prisma.expense.update({
    where: { id },
    data: {
      month: body.month ?? existing.month,
      name: body.name ?? existing.name,
      amount: body.amount !== undefined ? Math.round(Number(body.amount)) : existing.amount,
      note: body.note !== undefined ? body.note || null : existing.note,
    },
  });
  await logAudit(auth.user.id, "update-expense", { id });
  return ok({ id: expense.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  bustReadCache();
  await prisma.expense.delete({ where: { id: Number(params.id) } }).catch(() => null);
  await logAudit(auth.user.id, "delete-expense", { id: Number(params.id) });
  return ok({ deleted: true });
}
