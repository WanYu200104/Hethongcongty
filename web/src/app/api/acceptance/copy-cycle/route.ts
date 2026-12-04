import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth, monthRange, addMonths } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

/** Sao chép các override của 1 tháng (chu kỳ 26→25) sang tháng khác. */
export async function POST(req: Request) {
  const auth = await requireAuth("acceptance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ fromMonth?: string; toMonth?: string }>(req);
  const fromMonth = body.fromMonth;
  const toMonth = body.toMonth;
  if (!fromMonth || !toMonth) return fail("Thiếu tháng nguồn hoặc tháng đích", 400);
  const fromRange = monthRange(addMonths(fromMonth, -1));
  const cycleFrom = parseDate(`${addMonths(fromMonth, -1)}-26`)!;
  const cycleTo = parseDate(`${fromMonth}-25`)!;
  void fromRange;
  const overrides = await prisma.sessionOverride.findMany({
    where: { date: { gte: cycleFrom, lte: cycleTo } },
  });
  // Dịch theo tháng: giữ nguyên ngày trong tháng, đổi tháng (26 tháng trước →
  // 26 tháng trước của tháng đích; 1–25 → 1–25 tháng đích).
  const shiftMonth = (d: Date): Date => {
    const day = d.getUTCDate();
    const fromPrev = addMonths(fromMonth, -1);
    const toPrev = addMonths(toMonth, -1);
    if (d.toISOString().slice(0, 7) === fromPrev) {
      return parseDate(`${toPrev}-${String(day).padStart(2, "0")}`)!;
    }
    return parseDate(`${toMonth}-${String(day).padStart(2, "0")}`)!;
  };
  let copied = 0;
  for (const o of overrides) {
    const newDate = shiftMonth(o.date);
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
  await logAudit(auth.user.id, "copy-cycle", { from: fromMonth, to: toMonth, copied });
  return ok({ copied });
}
