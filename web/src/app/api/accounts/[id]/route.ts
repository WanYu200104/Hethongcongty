import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth, ALL_PERMISSIONS } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  const body = await readBody<{ staffId?: number | null; permissions?: string[] }>(req);
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy tài khoản", 404);
  const permissions = body.permissions
    ? body.permissions.filter((p) => (ALL_PERMISSIONS as readonly string[]).includes(p))
    : undefined;
  const account = await prisma.account.update({
    where: { id },
    data: {
      ...(body.staffId !== undefined ? { staffId: body.staffId } : {}),
      ...(permissions !== undefined ? { permissions } : {}),
    },
  });
  await logAudit(auth.user.id, "update-account", { id });
  return ok({ id: account.id, username: account.username });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  if (id === auth.user.id) return fail("Không thể xóa tài khoản đang đăng nhập", 400);
  await prisma.session.deleteMany({ where: { accountId: id } });
  await prisma.account.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-account", { id });
  return ok({ deleted: true });
}
