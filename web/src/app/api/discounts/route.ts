import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const enrollmentId = new URL(req.url).searchParams.get("enrollmentId");
  const rows = await prisma.discount.findMany({
    where: enrollmentId ? { enrollmentId: Number(enrollmentId) } : {},
    orderBy: { startMonth: "asc" },
  });
  return ok(
    rows.map((d) => ({
      id: d.id,
      enrollmentId: d.enrollmentId,
      kind: d.kind,
      value: d.value,
      reason: d.reason ?? "",
      startMonth: d.startMonth,
      endMonth: d.endMonth ?? null,
    }))
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    enrollmentId?: number;
    kind?: string;
    value?: number;
    reason?: string;
    startMonth?: string;
    endMonth?: string | null;
  }>(req);
  if (!body.enrollmentId || !body.kind || body.value == null || !body.startMonth) {
    return fail("Thiếu ghi danh/loại giảm/giá trị/tháng bắt đầu", 400);
  }
  if (body.kind !== "percent" && body.kind !== "amount") return fail("Loại giảm chỉ là percent hoặc amount", 400);
  const discount = await prisma.discount.create({
    data: {
      enrollmentId: Number(body.enrollmentId),
      kind: body.kind,
      value: Math.round(Number(body.value)),
      reason: body.reason ?? null,
      startMonth: body.startMonth,
      endMonth: body.endMonth ?? null,
    },
  });
  await logAudit(auth.user.id, "create-discount", { id: discount.id });
  return ok({ id: discount.id }, 201);
}
