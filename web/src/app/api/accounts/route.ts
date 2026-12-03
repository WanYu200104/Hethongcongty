import { prisma } from "@/lib/prisma";
import { fail, hashPassword, makeSalt, ok, readBody, requireAuth, ALL_PERMISSIONS } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const rows = await prisma.account.findMany({
    include: { staff: true },
    orderBy: { username: "asc" },
  });
  return ok(
    rows.map((a) => ({
      id: a.id,
      username: a.username,
      staffId: a.staffId ?? null,
      staffName: a.staff?.name ?? null,
      permissions: Array.isArray(a.permissions) ? (a.permissions as string[]) : [],
      createdAt: a.createdAt.toISOString(),
    }))
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth("accounts");
  if (!auth.user) return auth.response!;
  const body = await readBody<{
    username?: string;
    password?: string;
    staffId?: number | null;
    permissions?: string[];
  }>(req);
  const username = (body.username ?? "").trim();
  if (!username || !body.password || body.password.length < 8) {
    return fail("Tên đăng nhập và mật khẩu tối thiểu 8 ký tự là bắt buộc", 400);
  }
  const permissions = (body.permissions ?? []).filter((p) => (ALL_PERMISSIONS as readonly string[]).includes(p));
  const existing = await prisma.account.findUnique({ where: { username } });
  if (existing) return fail("Tên đăng nhập đã tồn tại", 400);
  const salt = makeSalt();
  const account = await prisma.account.create({
    data: {
      username,
      passwordSalt: salt,
      passwordHash: hashPassword(body.password, salt),
      staffId: body.staffId ?? null,
      permissions,
    },
  });
  await logAudit(auth.user.id, "create-account", { id: account.id, username });
  return ok({ id: account.id, username: account.username }, 201);
}
