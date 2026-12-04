import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{ kind?: string; value?: number; reason?: string; startMonth?: string; endMonth?: string | null }>(req);
  const existing = await prisma.discount.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy giảm giá", 404);
  if (body.kind && body.kind !== "percent" && body.kind !== "amount") return fail("Loại giảm chỉ là percent hoặc amount", 400);
  const discount = await prisma.discount.update({
    where: { id },
    data: {
      kind: body.kind ?? existing.kind,
      value: body.value !== undefined ? Math.round(Number(body.value)) : existing.value,
      reason: body.reason !== undefined ? body.reason || null : existing.reason,
      startMonth: body.startMonth ?? existing.startMonth,
      endMonth: body.endMonth !== undefined ? body.endMonth || null : existing.endMonth,
    },
  });
  await logAudit(auth.user.id, "update-discount", { id });
  return ok({ id: discount.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  await prisma.discount.delete({ where: { id: Number(params.id) } }).catch(() => null);
  await logAudit(auth.user.id, "delete-discount", { id: Number(params.id) });
  return ok({ deleted: true });
}
