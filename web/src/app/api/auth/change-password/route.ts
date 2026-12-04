import { cookies } from "next/headers";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { fail, hashPassword, makeSalt, ok, readBody, requireAuth, verifyPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.user) return auth.response!;
  const user = auth.user;
  // Chỉ tài khoản quản trị (được cấp tab Quản lý tài khoản) mới tự đổi được
  // mật khẩu của mình; tài khoản phụ dùng mật khẩu do quản trị viên cấp.
  if (!user.permissions.includes("accounts")) {
    return fail("Tài khoản phụ không được tự đổi mật khẩu, liên hệ quản trị viên", 403);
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
  // Thu hồi các phiên khác của tài khoản này (giữ phiên hiện tại).
  const token = cookies().get("session")?.value;
  if (token) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await prisma.session.deleteMany({
      where: { accountId: user.id, tokenHash: { not: tokenHash } },
    });
  }
  await logAudit(user.id, "change-password", { username: user.username });
  return ok({ changed: true });
}
