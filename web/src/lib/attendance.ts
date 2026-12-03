import { prisma } from "./prisma";
import { getAttendanceScope, type SessionUser } from "./auth";
import { generateSessions } from "./ledger";

/** Kiểm tra server-side trước khi ghi điểm danh (A2/I1). */
export async function validateMark(
  user: SessionUser,
  classId: number,
  enrollmentId: number,
  date: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const scope = await getAttendanceScope(user);
  if (scope && !scope.includes(classId)) {
    return { ok: false, error: "Bạn không có quyền điểm danh lớp này" };
  }
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { class: { include: { slots: true } } },
  });
  if (!enrollment) return { ok: false, error: "Không tìm thấy ghi danh" };
  if (enrollment.classId !== classId) return { ok: false, error: "Ghi danh không thuộc lớp này" };
  const sessions = await generateSessions(enrollment.class, date.slice(0, 7));
  const session = sessions.find((s) => s.date === date);
  if (!session) return { ok: false, error: "Ngày này lớp không có buổi học" };
  if (session.isHoliday) return { ok: false, error: "Ngày lễ, không điểm danh" };
  if (session.isCancelled) return { ok: false, error: "Buổi học đã hủy, không điểm danh" };
  return { ok: true };
}
