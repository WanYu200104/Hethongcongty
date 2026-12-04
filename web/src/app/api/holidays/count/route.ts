import { prisma } from "@/lib/prisma";
import { ok, parseDate, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Đếm số dấu điểm danh học sinh đã chấm trong một ngày (toàn trung tâm,
// hoặc chỉ một lớp khi truyền classId) — giao diện dùng để cảnh báo trước
// khi tạo ngày nghỉ (hệ gốc: countattendanceondate).
export async function GET(req: Request) {
  const auth = await requireAuth("settings");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const date = parseDate(url.searchParams.get("date"));
  const classIdParam = url.searchParams.get("classId");
  const classId = classIdParam ? Number(classIdParam) : null;
  if (!date) return ok({ count: 0 });
  const where: { date: Date; enrollmentId?: { in: number[] } } = { date };
  if (classId != null) {
    const ens = await prisma.enrollment.findMany({ where: { classId }, select: { id: true } });
    where.enrollmentId = { in: ens.map((e) => e.id) };
  }
  const count = await prisma.studentAttendance.count({ where });
  return ok({ count });
}
