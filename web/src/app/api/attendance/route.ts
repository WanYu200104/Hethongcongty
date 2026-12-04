import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { ATTENDANCE_STATUSES } from "@/lib/constants";
import { validateMark } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    classId?: number;
    date?: string;
    marks?: { enrollmentId: number; status: string }[];
  }>(req);
  const classId = Number(body.classId);
  const date = body.date;
  const marks = body.marks ?? [];
  if (!classId || !date || !marks.length) return fail("Thiếu lớp/ngày/danh sách điểm danh", 400);
  const dateObj = parseDate(date);
  if (!dateObj) return fail("Ngày không hợp lệ", 400);

  for (const m of marks) {
    if (!ATTENDANCE_STATUSES.includes(m.status as never)) {
      return fail(`Trạng thái điểm danh không hợp lệ: ${m.status}`, 400);
    }
    const check = await validateMark(auth.user, classId, Number(m.enrollmentId), date);
    if (!check.ok) return fail(check.error, 400);
  }
  for (const m of marks) {
    await prisma.studentAttendance.upsert({
      where: { enrollmentId_date: { enrollmentId: Number(m.enrollmentId), date: dateObj } },
      update: { status: m.status },
      create: { enrollmentId: Number(m.enrollmentId), date: dateObj, status: m.status },
    });
  }
  await logAudit(auth.user.id, "save-attendance", { classId, date, count: marks.length });
  return ok({ saved: marks.length });
}
