import { prisma } from "@/lib/prisma";
import { fail, fmtDate, getAttendanceScope, ok, parseDate, requireAuth } from "@/lib/auth";
import { createLedgerContext, generateSessions, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("attendance");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? fmtDate(new Date())!;
  const classIdParam = url.searchParams.get("classId");
  const scope = await getAttendanceScope(auth.user);

  let classes = await prisma.class.findMany({
    include: { slots: true },
    orderBy: { name: "asc" },
  });
  if (scope) classes = classes.filter((c) => scope.includes(c.id));
  if (classIdParam) {
    const cid = Number(classIdParam);
    if (scope && !scope.includes(cid)) return fail("Bạn không có quyền xem lớp này", 403);
    classes = classes.filter((c) => c.id === cid);
  }

  // Các lớp độc lập nên xử lý song song có giới hạn (trước đây 3 await nối
  // tiếp/lớp: buổi học → ghi danh → điểm danh). mapLimit giữ đúng thứ tự
  // lớp nên daySessions trả về cùng thứ tự như trước.
  const ctx = createLedgerContext();
  const daySessions = (
    await mapLimit(classes, LEDGER_CONCURRENCY, async (cls) => {
      const sessions = await generateSessions(cls, date.slice(0, 7), undefined, ctx);
      const s = sessions.find((x) => x.date === date);
      if (!s) return null;
      const enrollments = await prisma.enrollment.findMany({
        where: { classId: cls.id, status: "Đang học" },
        select: { id: true, startDate: true, endDate: true },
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
        select: { enrollmentId: true },
      });
      return {
        classId: cls.id,
        className: cls.name,
        startTime: s.startTime,
        endTime: s.endTime,
        isHoliday: s.isHoliday,
        isCancelled: s.isCancelled,
        done: active.length > 0 && marks.length >= active.length,
        markedCount: marks.length,
        total: active.length,
      };
    })
  ).filter((d): d is NonNullable<typeof d> => d !== null);

  // Học sinh của lớp được chọn (chỉ ghi danh "Đang học" trong khoảng ngày bắt đầu).
  let students: { enrollmentId: number; studentId: number; name: string; status: string }[] = [];
  if (classIdParam) {
    const cid = Number(classIdParam);
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: cid, status: "Đang học" },
      select: { id: true, studentId: true, startDate: true, endDate: true, student: { select: { name: true } } },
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
      select: { enrollmentId: true, status: true },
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
