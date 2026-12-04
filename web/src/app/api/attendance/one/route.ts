import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { ATTENDANCE_STATUSES } from "@/lib/constants";
import { validateMark } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ enrollmentId?: number; date?: string; status?: string }>(req);
  const enrollmentId = Number(body.enrollmentId);
  const date = body.date;
  const status = body.status;
  if (!enrollmentId || !date || !status) return fail("Thiếu ghi danh/ngày/trạng thái", 400);
  if (!ATTENDANCE_STATUSES.includes(status as never)) return fail("Trạng thái điểm danh không hợp lệ", 400);
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId } });
  if (!enrollment) return fail("Không tìm thấy ghi danh", 404);
  const check = await validateMark(auth.user, enrollment.classId, enrollmentId, date);
  if (!check.ok) return fail(check.error, 400);
  await prisma.studentAttendance.upsert({
    where: { enrollmentId_date: { enrollmentId, date: parseDate(date)! } },
    update: { status },
    create: { enrollmentId, date: parseDate(date)!, status },
  });
  await logAudit(auth.user.id, "save-attendance-one", { enrollmentId, date, status });
  return ok({ saved: true });
}
