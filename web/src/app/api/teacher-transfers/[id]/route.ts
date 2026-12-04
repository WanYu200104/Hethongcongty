import { prisma } from "@/lib/prisma";
import { fail, ok, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("settlement");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const before = await prisma.teacherTransfer.findUnique({ where: { id } });
  if (!before) return fail("Không tìm thấy khoản chuyển", 404);
  await prisma.teacherTransfer.delete({ where: { id } });
  await logAudit(auth.user.id, "teacher-transfer-deleted", {
    id,
    amount: before.amount,
    staffId: before.staffId,
  });
  return ok({ ok: true });
}
