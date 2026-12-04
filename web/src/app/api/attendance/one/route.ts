import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { ATTENDANCE_STATUSES } from "@/lib/constants";
import { validateMark } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Gốc (setstudentattendance): status "" / "none" = xóa điểm danh đã chấm.
export async function POST(req: Request) {
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ enrollmentId?: number; date?: string; status?: string }>(req);
  const enrollmentId = Number(body.enrollmentId);
  const date = body.date;
  const status = body.status ?? "";
  if (!enrollmentId || !date) return fail("Thiếu ghi danh/ngày điểm danh", 400);
  const dateObj = parseDate(date);
  if (!dateObj) return fail("Ngày không hợp lệ", 400);
  if (!status || status === "none") {
    await prisma.studentAttendance.deleteMany({ where: { enrollmentId, date: dateObj } });
    await logAudit(auth.user.id, "clear-attendance-one", { enrollmentId, date });
    return ok({ saved: true });
  }
  if (!ATTENDANCE_STATUSES.includes(status as never)) return fail("Trạng thái điểm danh không hợp lệ", 400);
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId } });
  if (!enrollment) return fail("Không tìm thấy ghi danh", 404);
  const check = await validateMark(auth.user, enrollment.classId, enrollmentId, date);
  if (!check.ok) return fail(check.error, 400);
  await prisma.studentAttendance.upsert({
    where: { enrollmentId_date: { enrollmentId, date: dateObj } },
    update: { status },
    create: { enrollmentId, date: dateObj, status },
  });
  await logAudit(auth.user.id, "save-attendance-one", { enrollmentId, date, status });
  return ok({ saved: true });
}
