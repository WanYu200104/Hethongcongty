import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.user) return auth.response!;
  const rows = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
  return ok(rows.map((h) => ({ id: h.id, date: fmtDate(h.date), name: h.name, classId: h.classId ?? null })));
}

export async function POST(req: Request) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ date?: string; name?: string; classId?: number | null }>(req);
  const date = parseDate(body.date);
  if (!date || !body.name) return fail("Thiếu ngày hoặc tên ngày nghỉ", 400);
  const row = await prisma.holiday.create({
    data: { date, name: body.name, classId: body.classId ?? null },
  });
  await logAudit(auth.user.id, "create-holiday", { id: row.id, date: body.date, name: body.name });
  return ok({ id: row.id, date: fmtDate(row.date), name: row.name, classId: row.classId ?? null }, 201);
}
