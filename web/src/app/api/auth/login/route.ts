import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, fail, ok, readBody, sessionCookie, verifyPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await readBody<{ username?: string; password?: string }>(req);
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (!username || !password) return fail("Thiếu tên đăng nhập hoặc mật khẩu", 400);
  const account = await prisma.account.findUnique({ where: { username } });
  if (!account || account.active === false || !verifyPassword(password, account.passwordSalt, account.passwordHash)) {
    return NextResponse.json({ ok: false, error: "Tên đăng nhập hoặc mật khẩu không đúng" }, { status: 401 });
  }
  const token = await createSession(account.id);
  const permissions = Array.isArray(account.permissions) ? (account.permissions as string[]) : [];
  await logAudit(account.id, "login", { username });
  const res = NextResponse.json({
    ok: true,
    data: { user: { id: account.id, username: account.username, staffId: account.staffId ?? null, permissions } },
  });
  res.headers.set("Set-Cookie", sessionCookie(token));
  return res;
}
