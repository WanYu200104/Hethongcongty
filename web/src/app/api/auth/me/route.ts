import { getSessionUser, ok, fail } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return fail("Chưa đăng nhập", 401);
  return ok({ user });
}
