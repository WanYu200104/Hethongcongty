import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month");
  if (!month) return fail("Thiếu tháng", 400);
  const row = await prisma.classMonthSetting.findUnique({
    where: { classId_month: { classId: Number(params.id), month } },
  });
  return ok({ price: row ? row.pricePerSession : null });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ month?: string; price?: number | null }>(req);
  if (!body.month) return fail("Thiếu tháng", 400);
  const classId = Number(params.id);
  if (body.price == null) {
    await prisma.classMonthSetting.delete({ where: { classId_month: { classId, month: body.month } } }).catch(() => null);
    await logAudit(auth.user.id, "delete-month-price", { classId, month: body.month });
    return ok({ price: null });
  }
  const row = await prisma.classMonthSetting.upsert({
    where: { classId_month: { classId, month: body.month } },
    update: { pricePerSession: Number(body.price) },
    create: { classId, month: body.month, pricePerSession: Number(body.price) },
  });
  await logAudit(auth.user.id, "set-month-price", { classId, month: body.month, price: row.pricePerSession });
  return ok({ price: row.pricePerSession });
}
