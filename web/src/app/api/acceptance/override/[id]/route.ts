import { prisma } from "@/lib/prisma";
import { ok, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  await prisma.sessionOverride.delete({ where: { id: Number(params.id) } }).catch(() => null);
  await logAudit(auth.user.id, "delete-override", { id: Number(params.id) });
  return ok({ deleted: true });
}
