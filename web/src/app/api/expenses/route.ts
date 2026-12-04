import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month");
  const rows = await prisma.expense.findMany({
    where: month ? { month } : {},
    orderBy: { id: "asc" },
  });
  return ok(rows.map((e) => ({ id: e.id, month: e.month, name: e.name, amount: e.amount, note: e.note ?? "" })));
}

export async function POST(req: Request) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ month?: string; name?: string; amount?: number; note?: string }>(req);
  if (!body.month || !body.name || body.amount == null) return fail("Thiếu tháng/tên/số tiền", 400);
  const expense = await prisma.expense.create({
    data: { month: body.month, name: body.name, amount: Math.round(Number(body.amount)), note: body.note ?? null },
  });
  await logAudit(auth.user.id, "create-expense", { id: expense.id, month: body.month });
  return ok({ id: expense.id }, 201);
}
