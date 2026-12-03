import { fail, ok, requireAuth } from "@/lib/auth";
import { computeSettlement } from "@/lib/settlement";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("settlement");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const staffId = Number(url.searchParams.get("staffId"));
  const month = url.searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  if (!staffId) return fail("Thiếu nhân sự", 400);
  // Nhân sự chỉ xem đối soát của chính mình (trừ khi có quyền classes — quản lý).
  if (auth.user.staffId && auth.user.staffId !== staffId && !auth.user.permissions.includes("classes")) {
    return fail("Bạn chỉ xem được đối soát của chính mình", 403);
  }
  return ok(await computeSettlement(staffId, month));
}
