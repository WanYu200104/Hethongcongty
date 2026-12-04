import { prisma } from "@/lib/prisma";
import { ok, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  await prisma.unmatchedPayment.delete({ where: { id: Number(params.id) } }).catch(() => null);
  await logAudit(auth.user.id, "delete-unmatched", { id: Number(params.id) });
  return ok({ ok: true });
}
