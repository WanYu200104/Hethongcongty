import { prisma } from "@/lib/prisma";
import { fail, getSessionUser, hashPassword, makeSalt, ok, readBody, requireAuth, verifyPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.user) return auth.response!;
  const user = auth.user;
  // Tài khoản gắn nhân sự không được tự đổi mật khẩu (chỉ admin tự đổi của mình).
  if (user.staffId != null) {
    return fail("Tài khoản nhân sự không được tự đổi mật khẩu, liên hệ quản trị viên", 403);
  }
  const body = await readBody<{ currentPassword?: string; newPassword?: string }>(req);
  const newPassword = body.newPassword ?? "";
  if (newPassword.length < 8) return fail("Mật khẩu mới tối thiểu 8 ký tự", 400);
  const account = await prisma.account.findUnique({ where: { id: user.id } });
  if (!account) return fail("Không tìm thấy tài khoản", 404);
  if (!verifyPassword(body.currentPassword ?? "", account.passwordSalt, account.passwordHash)) {
    return fail("Mật khẩu hiện tại không đúng", 401);
  }
  const salt = makeSalt();
  await prisma.account.update({
    where: { id: user.id },
    data: { passwordSalt: salt, passwordHash: hashPassword(newPassword, salt) },
  });
  await logAudit(user.id, "change-password", { username: user.username });
  return ok({ changed: true });
}
