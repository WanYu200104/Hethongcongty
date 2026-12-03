import { fail, ok, requireAuth } from "@/lib/auth";
import { suggestRefund } from "@/lib/ledger";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const enrollmentId = Number(url.searchParams.get("enrollmentId"));
  const month = url.searchParams.get("month");
  if (!enrollmentId || !month) return fail("Thiếu ghi danh hoặc tháng", 400);
  const sessionsUsedRaw = url.searchParams.get("sessionsUsed");
  const result = await suggestRefund(
    enrollmentId,
    month,
    sessionsUsedRaw == null ? undefined : Number(sessionsUsedRaw)
  );
  if (!result) return fail("Không tìm thấy ghi danh", 404);
  return ok(result);
}
