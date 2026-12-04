import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthRange, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("staffAttendance");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  const { from, to } = monthRange(month);
  const days: string[] = [];
  const cur = parseDate(from)!;
  const end = parseDate(to)!;
  while (cur <= end) {
    days.push(fmtDate(cur)!);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  const staffList = await prisma.staff.findMany({ orderBy: { name: "asc" } });
  const marks = await prisma.staffAttendance.findMany({
    where: { date: { gte: parseDate(from)!, lte: parseDate(to)! } },
  });
  const rows = staffList.map((s) => {
    const map: Record<string, string> = {};
    for (const m of marks) {
      if (m.staffId === s.id) map[fmtDate(m.date)!] = m.status;
    }
    return { staffId: s.id, name: s.name, marks: map };
  });
  return ok({ month, days, rows });
}

export async function POST(req: Request) {
  const auth = await requireAuth("staffAttendance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ staffId?: number; date?: string; status?: string }>(req);
  if (!body.staffId || !body.date || !body.status) return fail("Thiếu nhân sự/ngày/trạng thái", 400);
  const staff = await prisma.staff.findUnique({ where: { id: Number(body.staffId) } });
  if (!staff) return fail("Không tìm thấy nhân sự", 404);
  await prisma.staffAttendance.upsert({
    where: { staffId_date: { staffId: staff.id, date: parseDate(body.date)! } },
    update: { status: body.status },
    create: { staffId: staff.id, date: parseDate(body.date)!, status: body.status },
  });
  await logAudit(auth.user.id, "save-staff-attendance", { staffId: staff.id, date: body.date });
  return ok({ saved: true });
}
