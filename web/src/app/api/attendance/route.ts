import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { ATTENDANCE_STATUSES } from "@/lib/constants";
import { validateMark } from "@/lib/attendance";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Gốc (saveclassattendance): mỗi dấu tự kiểm tra — dấu không hợp lệ bị bỏ
// qua và trả về trong skipped kèm lý do, không làm hỏng cả buổi. Trạng thái
// rỗng = xóa điểm danh đã chấm.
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
  if (!classId || !date) return fail("Thiếu lớp/ngày điểm danh", 400);
  const dateObj = parseDate(date);
  if (!dateObj) return fail("Ngày không hợp lệ", 400);

  const skipped: { enrollmentId: number; reason: string }[] = [];
  let saved = 0;
  for (const m of marks) {
    const enrollmentId = Number(m.enrollmentId);
    const status = m.status ?? "";
    if (!status) {
      await prisma.studentAttendance.deleteMany({ where: { enrollmentId, date: dateObj } });
      continue;
    }
    if (!ATTENDANCE_STATUSES.includes(status as never)) {
      skipped.push({ enrollmentId, reason: `Trạng thái điểm danh không hợp lệ: ${status}` });
      continue;
    }
    const check = await validateMark(auth.user, classId, enrollmentId, date);
    if (!check.ok) {
      skipped.push({ enrollmentId, reason: check.error });
      continue;
    }
    await prisma.studentAttendance.upsert({
      where: { enrollmentId_date: { enrollmentId, date: dateObj } },
      update: { status },
      create: { enrollmentId, date: dateObj, status },
    });
    saved += 1;
  }
  await logAudit(auth.user.id, "save-attendance", { classId, date, count: saved, skipped: skipped.length });
  return ok({ saved, skipped });
}

export async function GET(req: Request) {
  // Đếm số dấu điểm danh đã chấm trong một ngày (gốc: countattendanceondate)
  // — giao diện dùng để cảnh báo trước khi hủy buổi trùng ngày đã điểm danh.
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const date = url.searchParams.get("date");
  const classId = url.searchParams.get("classId");
  if (!date) return fail("Thiếu ngày", 400);
  const dateObj = parseDate(date);
  if (!dateObj) return fail("Ngày không hợp lệ", 400);
  let enrollmentIds: number[] | undefined;
  if (classId) {
    const ens = await prisma.enrollment.findMany({ where: { classId: Number(classId) }, select: { id: true } });
    enrollmentIds = ens.map((e) => e.id);
  }
  const count = await prisma.studentAttendance.count({
    where: { date: dateObj, ...(enrollmentIds ? { enrollmentId: { in: enrollmentIds } } : {}) },
  });
  return ok({ count });
}
