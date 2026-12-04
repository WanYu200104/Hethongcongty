import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthRange, ok, parseDate, readBody, requireAuth, addMonths } from "@/lib/auth";
import { buildLedger, createLedgerContext, generateSessions, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { getSettingNum } from "@/lib/settings";
import { logAudit } from "@/lib/audit";
import { getCached, bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

type SlotInput = { id?: number; weekday: number; startTime: string; endTime: string; teacherId?: number | null; roomId: number; roomPrice?: number | null };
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
    const cls = await prisma.class.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        subject: true,
        grade: true,
        type: true,
        startDate: true,
        endDate: true,
        note: true,
        defaultTuitionPerSession: true,
        slots: {
          select: {
            id: true,
            weekday: true,
            startTime: true,
            endTime: true,
            teacherId: true,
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
            reservedFrom: true,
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

    const ctx = createLedgerContext();
    const sessions = await generateSessions(cls, month, undefined, ctx);
    // Buổi hiệu dụng = buổi không bị hủy (lễ + hủy đều isCancelled).
    const held = sessions.filter((s) => !s.isCancelled);
    const sessionsHeld = held.length;
    const sessionsCancelled = sessions.filter((s) => s.isCancelled).length;

    // Lương GV theo buổi hiệu dụng: giáo viên dạy thay (override) nếu có,
    // không thì giáo viên của slot; lương lấy từ bảng giáo viên của lớp
    // (vai trò khác Trợ giảng), nếu không có thì lương mặc định của nhân sự.
    const staffRows = await prisma.staff.findMany({ select: { id: true, name: true, salaryPerSession: true } });
    const staffById = new Map(staffRows.map((s) => [s.id, s]));
    const slotById = new Map(cls.slots.map((s) => [s.id, s]));
    const teacherSalary = (staffId: number | null): number => {
      if (staffId == null) return 0;
      const ct = cls.teachers.find((t) => t.staffId === staffId && t.role !== "Trợ giảng");
      if (ct) return ct.salaryPerSession;
      return staffById.get(staffId)?.salaryPerSession ?? 0;
    };
    let teacherCost = 0;
    for (const s of held) {
      const teacherId = s.teacherId ?? slotById.get(s.classSessionId)?.teacherId ?? null;
      teacherCost += teacherSalary(teacherId);
    }
    const taList = cls.teachers.filter((t) => t.role === "Trợ giảng");
    const taCost = held.length * taList.reduce((sum, t) => sum + t.salaryPerSession, 0);
    // Tiền phòng gồm VAT phía giáo viên (setting vatTeacher, gốc 10%).
    const vatTeacher = await getSettingNum("vatTeacher");
    const roomCost = Math.round(
      held.filter((s) => !s.isOnline).reduce((sum, s) => sum + s.price, 0) * (1 + vatTeacher / 100),
    );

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
        sessions: ml?.sessions ?? 0,
        due: ml?.due ?? 0,
        allocated: ml?.allocated ?? 0,
        debtMonth: ml?.debt ?? 0,
        // Gốc: Còn nợ = tổng nợ lũy kế (max(0, −balance)) tới tháng này.
        totalDebt: ledger.totalDebt,
        balance: ledger.totalPaid - ledger.totalDue,
      };
    });
    const tuitionGross = students.reduce((s, st) => s + st.due, 0);
    const totalDebt = students.reduce((s, st) => s + st.totalDebt, 0);

    // Đã thu trong tháng = tiền đóng có ngày trong tháng (không phải phân bổ).
    const enrollmentIds = cls.enrollments.map((e) => e.id);
    const monthPayments = await prisma.payment.findMany({
      where: { enrollmentId: { in: enrollmentIds } },
      select: { amount: true, date: true },
    });
    const collectedInMonth = monthPayments
      .filter((p) => fmtDate(p.date)?.startsWith(month))
      .reduce((s, p) => s + p.amount, 0);

    // Cảnh báo ghi danh thiếu ngày (gốc: listclassstudents).
    const warnings: string[] = [];
    for (const e of cls.enrollments) {
      if (e.status === "Đã nghỉ" && !e.endDate) {
        warnings.push(`${e.student.name}: trạng thái “Đã nghỉ” nhưng chưa có ngày nghỉ — hệ thống vẫn tính học phí. Hãy bổ sung ngày nghỉ trong hồ sơ học sinh.`);
      } else if (e.status === "Bảo lưu" && !e.reservedFrom) {
        warnings.push(`${e.student.name}: trạng thái “Bảo lưu” nhưng chưa có ngày bảo lưu — hệ thống vẫn tính học phí. Hãy bổ sung ngày bảo lưu trong hồ sơ học sinh.`);
      }
    }

    // Điểm danh trong tháng (cho lưới điểm danh của lớp).
    const attRows = await prisma.studentAttendance.findMany({
      where: { enrollmentId: { in: enrollmentIds } },
      select: { enrollmentId: true, date: true, status: true },
    });
    const attendance = attRows
      .filter((a) => fmtDate(a.date)?.startsWith(month))
      .map((a) => ({ enrollmentId: a.enrollmentId, date: fmtDate(a.date)!, status: a.status, note: "" }));

    // Buổi học kèm thông tin điều chỉnh (ghi chú, id override) để mở hộp
    // "Điều chỉnh buổi" — giống sessionOut của hệ gốc.
    const range = monthRange(month);
    const slotIds = cls.slots.map((s) => s.id);
    const overrides = slotIds.length
      ? await prisma.sessionOverride.findMany({
          where: { classSessionId: { in: slotIds }, date: { gte: parseDate(range.from)!, lte: parseDate(range.to)! } },
          select: { id: true, classSessionId: true, date: true, kind: true, note: true },
        })
      : [];
    const overrideByKey = new Map(overrides.map((o) => [`${o.classSessionId}|${fmtDate(o.date)}`, o]));
    const sessionsOut = sessions.map((s) => {
      const ov = overrideByKey.get(`${s.classSessionId}|${s.date}`);
      const teacherId = s.teacherId ?? slotById.get(s.classSessionId)?.teacherId ?? null;
      return {
        date: s.date,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        slotId: s.classSessionId,
        overrideId: ov?.id ?? null,
        teacherId,
        teacherName: teacherId != null ? (staffById.get(teacherId)?.name ?? "") : "",
        roomId: s.roomId,
        roomName: s.roomName,
        roomPrice: s.price,
        online: s.isOnline,
        isMakeup: s.overrideKinds.includes("makeup"),
        isExtra: s.overrideKinds.includes("extra"),
        cancelledByHoliday: s.isHoliday,
        isCancelled: s.isCancelled,
        note: ov?.note ?? "",
      };
    });

    // Giá/buổi áp dụng trong tháng (giá riêng của tháng, nếu không thì mặc định).
    const monthSetting = await prisma.classMonthSetting.findUnique({
      where: { classId_month: { classId: id, month } },
    });
    const tuitionThisMonth = monthSetting ? monthSetting.pricePerSession : cls.defaultTuitionPerSession;

    return {
      id: cls.id,
      name: cls.name,
      subject: cls.subject,
      grade: cls.grade,
      type: cls.type,
      startDate: fmtDate(cls.startDate),
      endDate: fmtDate(cls.endDate),
      note: cls.note ?? "",
      defaultTuitionPerSession: cls.defaultTuitionPerSession,
      tuitionThisMonth,
      slots: cls.slots.map((s) => ({
        id: s.id,
        weekday: s.weekday,
        startTime: s.startTime,
        endTime: s.endTime,
        teacherId: s.teacherId ?? null,
        teacherName: s.teacherId != null ? (staffById.get(s.teacherId)?.name ?? "") : "",
        roomId: s.roomId,
        roomName: s.room.name,
        roomPrice: s.price ?? 0,
      })),
      teachers: cls.teachers.map((t) => ({
        staffId: t.staffId,
        staffName: t.staff.name,
        role: t.role,
        salaryPerSession: t.salaryPerSession,
      })),
      students,
      warnings,
      sessions: sessionsOut,
      stats: {
        sessionsHeld,
        sessionsCancelled,
        tuitionGross,
        teacherCost,
        taCost,
        roomCost,
        collectedInMonth,
        totalDebt,
      },
      attendance,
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
    startDate?: string | null;
    endDate?: string | null;
    note?: string;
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
        ...(body.startDate !== undefined ? { startDate: parseDate(body.startDate) } : {}),
        ...(body.endDate !== undefined ? { endDate: parseDate(body.endDate) } : {}),
        ...(body.note !== undefined ? { note: body.note || null } : {}),
        defaultTuitionPerSession: newTuition,
      },
    });

    // C1 — khóa giá: đổi giá mặc định thì ghi giá cũ vào class_month_settings
    // cho mọi tháng đã qua (từ tháng bắt đầu của lớp — ngày bắt đầu lớp hoặc
    // ghi danh sớm nhất — tới tháng trước), nếu chưa có giá riêng.
    if (newTuition !== oldTuition) {
      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      let firstMonth = existing.startDate ? fmtDate(existing.startDate)!.slice(0, 7) : currentMonth;
      const earliestEnr = await tx.enrollment.findFirst({
        where: { classId: id, startDate: { not: null } },
        orderBy: { startDate: "asc" },
        select: { startDate: true },
      });
      const enrMonth = earliestEnr?.startDate ? fmtDate(earliestEnr.startDate)!.slice(0, 7) : null;
      if (enrMonth && enrMonth < firstMonth) firstMonth = enrMonth;
      let m = firstMonth;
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
            data: {
              weekday: Number(s.weekday),
              startTime: s.startTime,
              endTime: s.endTime,
              teacherId: s.teacherId ? Number(s.teacherId) : null,
              roomId: Number(s.roomId),
              price: s.roomPrice != null ? Number(s.roomPrice) : null,
            },
          });
        } else {
          const created = await tx.classSlot.create({
            data: {
              classId: id,
              weekday: Number(s.weekday),
              startTime: s.startTime,
              endTime: s.endTime,
              teacherId: s.teacherId ? Number(s.teacherId) : null,
              roomId: Number(s.roomId),
              price: s.roomPrice != null ? Number(s.roomPrice) : null,
            },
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
