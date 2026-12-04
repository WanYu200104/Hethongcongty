import { fail, ok, requireAuth } from "@/lib/auth";
import { computeAcceptance } from "@/lib/acceptance";
import { getCached } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  if (!/^\d{4}-\d{2}$/.test(month)) return fail("Tháng không hợp lệ", 400);
  return ok(await getCached(req.url, () => computeAcceptance(month)));
}
