import { prisma } from "@/lib/prisma";
import { fail, fmtDate, getAttendanceScope, ok, parseDate, requireAuth } from "@/lib/auth";
import { generateSessions } from "@/lib/ledger";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? fmtDate(new Date())!;
  const classIdParam = url.searchParams.get("classId");
  const scope = await getAttendanceScope(auth.user);

  let classes = await prisma.class.findMany({
    include: { slots: true, teachers: { include: { staff: true } } },
    orderBy: { name: "asc" },
  });
  if (scope) classes = classes.filter((c) => scope.includes(c.id));
  if (classIdParam) {
    const cid = Number(classIdParam);
    if (scope && !scope.includes(cid)) return fail("Bạn không có quyền xem lớp này", 403);
    classes = classes.filter((c) => c.id === cid);
  }

  const daySessions = [];
  for (const cls of classes) {
    const sessions = await generateSessions(cls, date.slice(0, 7));
    const s = sessions.find((x) => x.date === date);
    if (!s) continue;
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: cls.id, status: "Đang học" },
    });
    const active = enrollments.filter((e) => {
      const sd = fmtDate(e.startDate);
      const ed = fmtDate(e.endDate);
      if (!sd || sd > date) return false;
      if (ed && ed < date) return false;
      return true;
    });
    const marks = await prisma.studentAttendance.findMany({
      where: { enrollmentId: { in: active.map((e) => e.id) }, date: parseDate(date)! },
    });
    daySessions.push({
      classId: cls.id,
      className: cls.name,
      startTime: s.startTime,
      endTime: s.endTime,
      isHoliday: s.isHoliday,
      isCancelled: s.isCancelled,
      done: active.length > 0 && marks.length >= active.length,
      markedCount: marks.length,
      total: active.length,
    });
  }

  // Học sinh của lớp được chọn (chỉ ghi danh "Đang học" trong khoảng ngày bắt đầu).
  let students: { enrollmentId: number; studentId: number; name: string; status: string }[] = [];
  if (classIdParam) {
    const cid = Number(classIdParam);
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: cid, status: "Đang học" },
      include: { student: true },
    });
    const active = enrollments.filter((e) => {
      const sd = fmtDate(e.startDate);
      const ed = fmtDate(e.endDate);
      if (!sd || sd > date) return false;
      if (ed && ed < date) return false;
      return true;
    });
    const marks = await prisma.studentAttendance.findMany({
      where: { enrollmentId: { in: active.map((e) => e.id) }, date: parseDate(date)! },
    });
    const markByEnr = new Map(marks.map((m) => [m.enrollmentId, m.status]));
    students = active.map((e) => ({
      enrollmentId: e.id,
      studentId: e.studentId,
      name: e.student.name,
      status: markByEnr.get(e.id) ?? "",
    }));
  }

  return ok({ date, daySessions, students });
}
