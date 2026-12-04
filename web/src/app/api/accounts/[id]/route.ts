import { prisma } from "@/lib/prisma";
import { fail, hashPassword, makeSalt, ok, readBody, requireAuth, ALL_PERMISSIONS } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  const body = await readBody<{
    username?: string;
    password?: string;
    staffId?: number | null;
    permissions?: string[];
    active?: boolean;
  }>(req);
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy tài khoản", 404);
  const username = (body.username ?? existing.username).trim();
  if (!username) return fail("Thiếu tên đăng nhập", 400);
  const rows = await prisma.account.findMany();
  const dup = rows.find((r) => r.username.trim().toLowerCase() === username.toLowerCase() && r.id !== id);
  if (dup) return fail(`Tên đăng nhập “${username}” đã có tài khoản khác dùng.`, 400);
  if (body.password && body.password.length < 8) {
    return fail("Mật khẩu cần ít nhất 8 ký tự.", 400);
  }
  const permissions = body.permissions
    ? body.permissions.filter((p) => (ALL_PERMISSIONS as readonly string[]).includes(p))
    : undefined;
  const data: {
    username: string;
    staffId?: number | null;
    permissions?: string[];
    active?: boolean;
    passwordHash?: string;
    passwordSalt?: string;
  } = {
    username,
    ...(body.staffId !== undefined ? { staffId: body.staffId } : {}),
    ...(permissions !== undefined ? { permissions } : {}),
    ...(body.active !== undefined ? { active: body.active } : {}),
  };
  if (body.password) {
    const salt = makeSalt();
    data.passwordSalt = salt;
    data.passwordHash = hashPassword(body.password, salt);
  }
  const account = await prisma.account.update({ where: { id }, data });
  if (body.password || body.active === false) {
    // Đổi mật khẩu hoặc khóa tài khoản: thu hồi mọi phiên đang mở của tài
    // khoản đó để mật khẩu cũ / tài khoản đã khóa không dùng tiếp.
    await prisma.session.deleteMany({ where: { accountId: id } });
  }
  await logAudit(auth.user.id, "update-account", {
    id,
    username,
    passwordChanged: Boolean(body.password),
  });
  return ok({ id: account.id, username: account.username });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  if (id === auth.user.id) return fail("Không thể xóa tài khoản đang đăng nhập", 400);
  const target = await prisma.account.findUnique({ where: { id } });
  if (!target) return fail("Không tìm thấy tài khoản", 404);
  const targetPerms = Array.isArray(target.permissions) ? (target.permissions as string[]) : [];
  if (targetPerms.includes("accounts")) {
    // Không xóa được tài khoản cuối cùng còn quyền Quản lý tài khoản.
    const others = await prisma.account.findMany({ where: { id: { not: id } } });
    const hasOtherAdmin = others.some(
      (a) => a.active && Array.isArray(a.permissions) && (a.permissions as string[]).includes("accounts"),
    );
    if (!hasOtherAdmin) {
      return fail("Không thể xóa tài khoản cuối cùng còn quyền Quản lý tài khoản.", 400);
    }
  }
  await prisma.session.deleteMany({ where: { accountId: id } });
  await prisma.account.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-account", { id, username: target.username });
  return ok({ deleted: true });
}
