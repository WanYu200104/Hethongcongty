import { prisma } from "@/lib/prisma";
import { fail, hashPassword, makeSalt, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const body = await readBody<{ newPassword?: string }>(req);
  const newPassword = body.newPassword ?? "";
  if (newPassword.length < 8) return fail("Mật khẩu mới tối thiểu 8 ký tự", 400);
  const account = await prisma.account.findUnique({ where: { id: Number(params.id) } });
  if (!account) return fail("Không tìm thấy tài khoản", 404);
  const salt = makeSalt();
  await prisma.account.update({
    where: { id: account.id },
    data: { passwordSalt: salt, passwordHash: hashPassword(newPassword, salt) },
  });
  // Hủy mọi session hiện tại của tài khoản đó.
  await prisma.session.deleteMany({ where: { accountId: account.id } });
  await logAudit(auth.user.id, "reset-password", { accountId: account.id, username: account.username });
  return ok({ reset: true });
}
