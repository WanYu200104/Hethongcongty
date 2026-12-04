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
    orderBy: { id: "asc" },
  });
  if (scope) classes = classes.filter((c) => scope.includes(c.id));
  if (classIdParam) {
    const cid = Number(classIdParam);
    if (scope && !scope.includes(cid)) return fail("Bạn không có quyền xem lớp này", 403);
  }
  const classOut = classes.map((c) => ({ id: c.id, name: c.name }));
  const staffRows = await prisma.staff.findMany({ select: { id: true, name: true } });
  const staffById = new Map(staffRows.map((s) => [s.id, s.name]));

  // Mọi buổi học trong ngày của các lớp trong phạm vi xem, kèm tiến độ
  // điểm danh, để giao diện hiện ngay các lớp cần điểm danh của ngày đó.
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
      const slot = cls.slots.find((x) => x.id === s.classSessionId);
      const teacherId = s.teacherId ?? slot?.teacherId ?? null;
      return {
        classId: cls.id,
        className: cls.name,
        startTime: s.startTime,
        endTime: s.endTime,
        teacherName: teacherId != null ? (staffById.get(teacherId) ?? "") : "",
        online: s.isOnline,
        // Gốc: buổi lễ vẫn hiện thẻ "Nghỉ lễ"; chỉ buổi bị hủy bằng ngoại lệ
        // mới không nằm trong danh sách buổi của ngày.
        cancelledByHoliday: s.isHoliday,
        isCancelled: s.overrideKinds.includes("cancel"),
        isMakeup: s.overrideKinds.includes("makeup"),
        isExtra: s.overrideKinds.includes("extra"),
        studentCount: active.length,
        markedCount: marks.length,
        done: active.length > 0 && marks.length >= active.length,
      };
    })
  ).filter((d): d is NonNullable<typeof d> => d !== null);

  // Học sinh của lớp được chọn (chỉ ghi danh "Đang học" trong khoảng ngày bắt đầu),
  // xếp theo tên như gốc.
  let students: { enrollmentId: number; studentId: number; studentName: string; studentCode: string; status: string; note: string }[] = [];
  let sessions: { startTime: string; endTime: string; teacherName: string; online: boolean; cancelledByHoliday: boolean; isMakeup: boolean; isExtra: boolean }[] = [];
  if (classIdParam) {
    const cid = Number(classIdParam);
    const cls = classes.find((c) => c.id === cid);
    if (cls) {
      const daySess = await generateSessions(cls, date.slice(0, 7), undefined, ctx);
      const slotById = new Map(cls.slots.map((x) => [x.id, x]));
      sessions = daySess
        .filter((s) => s.date === date)
        .map((s) => {
          const teacherId = s.teacherId ?? slotById.get(s.classSessionId)?.teacherId ?? null;
          return {
            startTime: s.startTime,
            endTime: s.endTime,
            teacherName: teacherId != null ? (staffById.get(teacherId) ?? "") : "",
            online: s.isOnline,
            cancelledByHoliday: s.isHoliday,
            isMakeup: s.overrideKinds.includes("makeup"),
            isExtra: s.overrideKinds.includes("extra"),
          };
        });
    }
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: cid, status: "Đang học" },
      select: { id: true, studentId: true, startDate: true, endDate: true, note: true, student: { select: { name: true, code: true } } },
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
    students = active
      .sort((a, b) => a.student.name.localeCompare(b.student.name, "vi"))
      .map((e) => ({
        enrollmentId: e.id,
        studentId: e.studentId,
        studentName: e.student.name,
        studentCode: e.student.code,
        status: markByEnr.get(e.id) ?? "",
        note: e.note ?? "",
      }));
  }

  return ok({ date, classes: classOut, daySessions, sessions, students, scoped: scope != null });
}
