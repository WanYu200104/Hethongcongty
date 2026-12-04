import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, readBody, requireAuth, addMonths } from "@/lib/auth";
import { buildLedger, createLedgerContext, generateSessions, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { getCached, bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

type SlotInput = { id?: number; weekday: number; startTime: string; endTime: string; roomId: number };
type TeacherInput = { staffId: number; role: string; salaryPerSession: number };

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const id = Number(params.id);
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  const data = await getCached(`classes:${id}:${month}`, async () => {
    // Chỉ lấy đúng cột dùng tới (select thay cho include đầy đủ — số liệu
    // tính ra không đổi). Trả null khi không có lớp (cache cả 404 tối đa
    // 60s; mọi mutation đều bust cache nên không cũ quá một lần ghi).
    const cls = await prisma.class.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        subject: true,
        grade: true,
        type: true,
        defaultTuitionPerSession: true,
        slots: {
          select: {
            id: true,
            weekday: true,
            startTime: true,
            endTime: true,
            roomId: true,
            price: true,
            room: { select: { name: true } },
          },
        },
        teachers: {
          select: {
            staffId: true,
            role: true,
            salaryPerSession: true,
            staff: { select: { name: true } },
          },
        },
        enrollments: {
          select: {
            id: true,
            studentId: true,
            status: true,
            startDate: true,
            endDate: true,
            student: { select: { code: true, name: true, school: true, phone: true } },
            class: {
              select: {
                id: true,
                name: true,
                defaultTuitionPerSession: true,
                slots: {
                  select: { id: true, weekday: true, startTime: true, endTime: true, roomId: true, price: true },
                },
              },
            },
          },
        },
      },
    });
    if (!cls) return null;

    // Tối ưu tốc độ: dùng chung LedgerContext cho cả buổi học của lớp lẫn sổ
    // từng ghi danh, tính sổ song song có giới hạn (mapLimit). Các ghi danh
    // độc lập; cộng dồn số nguyên nên thứ tự tính không ảnh hưởng kết quả;
    // mọi con số giữ nguyên.
    const ctx = createLedgerContext();
    const sessions = await generateSessions(cls, month, undefined, ctx);
    const sessionsHeld = sessions.filter((s) => !s.isCancelled).length;
    const sessionsCancelled = sessions.filter((s) => s.isCancelled).length;
    const roomCost = sessions
      .filter((s) => !s.isCancelled && !s.isOnline)
      .reduce((sum, s) => sum + s.price, 0);

    const ledgers = await mapLimit(cls.enrollments, LEDGER_CONCURRENCY, (enr) =>
      buildLedger(enr as never, [month], ctx)
    );
    const students = ledgers.map((ledger, i) => {
      const enr = cls.enrollments[i];
      const ml = ledger.months[0];
      return {
        enrollmentId: enr.id,
        studentId: enr.studentId,
        code: enr.student.code,
        name: enr.student.name,
        school: enr.student.school ?? "",
        phone: enr.student.phone ?? "",
        status: enr.status,
        startDate: fmtDate(enr.startDate),
        endDate: fmtDate(enr.endDate),
        sessionsInMonth: ml?.sessions ?? 0,
        pricePerSession: ml?.pricePerSession ?? cls.defaultTuitionPerSession,
        due: ml?.due ?? 0,
        allocated: ml?.allocated ?? 0,
        debt: ml?.debt ?? 0,
      };
    });
    const tuitionGross = students.reduce((s, st) => s + st.due, 0);

    return {
      id: cls.id,
      name: cls.name,
      subject: cls.subject,
      grade: cls.grade,
      type: cls.type,
      defaultTuitionPerSession: cls.defaultTuitionPerSession,
      slots: cls.slots.map((s) => ({
        id: s.id,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        roomId: s.roomId,
        roomName: s.room.name,
      })),
      teachers: cls.teachers.map((t) => ({
        staffId: t.staffId,
        staffName: t.staff.name,
        role: t.role,
        salaryPerSession: t.salaryPerSession,
      })),
      students,
      sessions: sessions.map((s) => ({
        date: s.date,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        roomName: s.roomName,
        isCancelled: s.isCancelled,
        isHoliday: s.isHoliday,
        isOnline: s.isOnline,
      })),
      sessionsHeld,
      sessionsCancelled,
      tuitionGross,
      roomCost,
    };
  });
  if (!data) return fail("Không tìm thấy lớp", 404);
  return ok(data);
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    name?: string;
    subject?: string;
    grade?: number;
    type?: string;
    defaultTuitionPerSession?: number;
    slots?: SlotInput[];
    teachers?: TeacherInput[];
  }>(req);
  const existing = await prisma.class.findUnique({ where: { id }, include: { slots: true } });
  if (!existing) return fail("Không tìm thấy lớp", 404);

  const oldTuition = existing.defaultTuitionPerSession;
  const newTuition = body.defaultTuitionPerSession ?? oldTuition;

  await prisma.$transaction(async (tx) => {
    await tx.class.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.subject !== undefined ? { subject: body.subject } : {}),
        ...(body.grade !== undefined ? { grade: Number(body.grade) } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        defaultTuitionPerSession: newTuition,
      },
    });

    // C1 — khóa giá: đổi giá mặc định thì ghi giá cũ vào class_month_settings
    // cho mọi tháng đã qua (từ 2026-06 tới tháng trước), nếu chưa có giá riêng.
    if (newTuition !== oldTuition) {
      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      let m = "2026-06";
      while (m < currentMonth) {
        await tx.classMonthSetting.upsert({
          where: { classId_month: { classId: id, month: m } },
          update: {},
          create: { classId: id, month: m, pricePerSession: oldTuition },
        });
        m = addMonths(m, 1);
      }
    }

    // Slots: GIỮ NGUYÊN id — update theo id, chỉ insert/delete khi cần (B2/B4).
    if (body.slots) {
      const keepIds = new Set<number>();
      for (const s of body.slots) {
        if (s.id && existing.slots.some((x) => x.id === s.id)) {
          keepIds.add(s.id);
          await tx.classSlot.update({
            where: { id: s.id },
            data: { weekday: Number(s.weekday), startTime: s.startTime, endTime: s.endTime, roomId: Number(s.roomId) },
          });
        } else {
          const created = await tx.classSlot.create({
            data: { classId: id, weekday: Number(s.weekday), startTime: s.startTime, endTime: s.endTime, roomId: Number(s.roomId) },
          });
          keepIds.add(created.id);
        }
      }
      await tx.classSlot.deleteMany({ where: { classId: id, id: { notIn: [...keepIds] } } });
    }

    if (body.teachers) {
      const keepStaff = new Set<number>();
      for (const t of body.teachers) {
        keepStaff.add(Number(t.staffId));
        await tx.classTeacher.upsert({
          where: { classId_staffId: { classId: id, staffId: Number(t.staffId) } },
          update: { role: t.role, salaryPerSession: Number(t.salaryPerSession ?? 0) },
          create: { classId: id, staffId: Number(t.staffId), role: t.role, salaryPerSession: Number(t.salaryPerSession ?? 0) },
        });
      }
      await tx.classTeacher.deleteMany({ where: { classId: id, staffId: { notIn: [...keepStaff] } } });
    }
  });

  await logAudit(auth.user.id, "update-class", { id, oldTuition, newTuition });
  return ok({ id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const count = await prisma.enrollment.count({ where: { classId: id } });
  if (count > 0) return fail("Lớp còn học sinh ghi danh, không thể xóa", 400);
  await prisma.class.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-class", { id });
  return ok({ deleted: true });
}
