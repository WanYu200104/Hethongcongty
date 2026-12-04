import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth, addMonths } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

function shiftDate(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/** Sao chép các override của 1 tuần sang tuần khác (giữ nguyên kind/room/teacher). */
export async function POST(req: Request) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ fromWeekStart?: string; toWeekStart?: string }>(req);
  const from = parseDate(body.fromWeekStart);
  const to = parseDate(body.toWeekStart);
  if (!from || !to) return fail("Thiếu ngày bắt đầu tuần nguồn hoặc tuần đích", 400);
  const diffDays = Math.round((to.getTime() - from.getTime()) / 86400000);
  const fromEnd = shiftDate(from, 6);
  const overrides = await prisma.sessionOverride.findMany({
    where: { date: { gte: from, lte: fromEnd } },
  });
  let copied = 0;
  for (const o of overrides) {
    const newDate = shiftDate(o.date, diffDays);
    const exists = await prisma.sessionOverride.findFirst({
      where: { classSessionId: o.classSessionId, date: newDate, kind: o.kind },
    });
    if (exists) continue;
    await prisma.sessionOverride.create({
      data: {
        classSessionId: o.classSessionId,
        date: newDate,
        kind: o.kind,
        roomId: o.roomId,
        teacherId: o.teacherId,
        note: o.note,
        applyToFollowingWeeks: false,
      },
    });
    copied += 1;
  }
  await logAudit(auth.user.id, "copy-week", { from: body.fromWeekStart, to: body.toWeekStart, copied });
  return ok({ copied });
}
