import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";
import { derivedSubjects, subjectToArray } from "@/lib/staffSubjects";

export const dynamic = "force-dynamic";

/* Thứ 0–6 (0 = Chủ nhật, theo slot) → 1–7 (1 = Thứ 2 … 7 = Chủ nhật, như hệ gốc). */
function toOrigWeekday(wd: number): number {
  return wd === 0 ? 7 : wd;
}

function weekdayOf(dateStr: string): number {
  const d = parseDate(dateStr)!;
  return d.getUTCDay() === 0 ? 7 : d.getUTCDay();
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  const staffId = Number(params.id);
  const staff = await prisma.staff.findUnique({
    where: { id: staffId },
    include: {
      classTeachers: { include: { class: { include: { slots: true } } } },
      teacherTransfers: { orderBy: { date: "asc" } },
    },
  });
  if (!staff) return fail("Không tìm thấy nhân sự", 404);

  const storedSubjects = Array.isArray(staff.subjects) ? (staff.subjects as string[]) : [];
  const classSubjects = staff.classTeachers.map((t) => t.class.subject);
  // Môn dạy còn suy từ các slot mà nhân sự là giáo viên của buổi cố định.
  const slotClasses = await prisma.classSlot.findMany({
    where: { teacherId: staffId },
    include: { class: { select: { subject: true } } },
  });
  for (const s of slotClasses) {
    if (s.class.subject && !classSubjects.includes(s.class.subject)) classSubjects.push(s.class.subject);
  }
  const subjects = derivedSubjects(staff.subjects, classSubjects);

  // Lớp phụ trách: một dòng cho mỗi buổi cố định — lớp mà nhân sự có vai trò
  // trong classTeachers, hoặc là giáo viên của slot (như hệ gốc getstaff).
  type ClassRow = {
    classId: number;
    className: string;
    weekday: number | null;
    startTime: string;
    endTime: string;
    roleInClass: string;
  };
  const classes: ClassRow[] = [];
  const seen = new Set<string>();
  const ctByClass = new Map(staff.classTeachers.map((ct) => [ct.classId, ct]));
  const allClasses = await prisma.class.findMany({ include: { slots: true } });
  for (const cls of allClasses) {
    const ct = ctByClass.get(cls.id);
    for (const slot of cls.slots) {
      const isSlotTeacher = slot.teacherId === staffId;
      if (!ct && !isSlotTeacher) continue;
      const key = `${cls.id}|${slot.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      classes.push({
        classId: cls.id,
        className: cls.name,
        weekday: toOrigWeekday(slot.weekday),
        startTime: slot.startTime,
        endTime: slot.endTime,
        roleInClass: ct ? ct.role : "GV chính",
      });
    }
  }
  const subs = await prisma.sessionOverride.findMany({
    where: { kind: "substitute", teacherId: staffId },
  });
  for (const o of subs) {
    // Lớp của override suy từ slot (classSessionId); override không gắn slot
    // thì không biết lớp nào nên bỏ qua (orphan, như hệ gốc).
    const slot = o.classSessionId != null
      ? await prisma.classSlot.findUnique({
          where: { id: o.classSessionId },
          include: { class: true },
        })
      : null;
    if (!slot) continue;
    if (classes.some((r) => r.classId === slot.classId && r.roleInClass === "Dạy thay")) continue;
    const key = `sub|${slot.classId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    classes.push({
      classId: slot.classId,
      className: slot.class.name,
      weekday: weekdayOf(fmtDate(o.date)!),
      startTime: slot.startTime,
      endTime: slot.endTime,
      roleInClass: "Dạy thay",
    });
  }

  return ok({
    id: staff.id,
    name: staff.name,
    role: staff.role,
    subject: storedSubjects.join(", "),
    subjects,
    cccd: staff.cccd ?? "",
    email: staff.email ?? "",
    phone: staff.phone ?? "",
    bankAccount: staff.bankAccount ?? "",
    bankName: staff.bankName ?? "",
    bankHolder: staff.bankHolder ?? "",
    startDate: fmtDate(staff.startDate),
    status: staff.status,
    salaryPerSession: staff.salaryPerSession,
    mgmtFeePercent: staff.mgmtFeePercent,
    note: staff.note ?? "",
    classes,
    transfers: staff.teacherTransfers.map((t) => ({
      id: t.id,
      date: fmtDate(t.date),
      amount: t.amount,
      note: t.note,
    })),
  });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    name?: string;
    role?: string;
    subject?: string | string[];
    subjects?: string[];
    cccd?: string;
    email?: string;
    phone?: string;
    bankAccount?: string;
    bankName?: string;
    bankHolder?: string;
    startDate?: string | null;
    status?: string;
    salaryPerSession?: number;
    mgmtFeePercent?: number | null;
    note?: string;
  }>(req);
  // Full record: client gửi đủ field; server chỉ cập nhật field có trong body.
  const existing = await prisma.staff.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy nhân sự", 404);
  const subjects = subjectToArray(body.subject) ?? body.subjects;
  const staff = await prisma.staff.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.role !== undefined ? { role: body.role } : {}),
      ...(subjects !== undefined ? { subjects } : {}),
      ...(body.cccd !== undefined ? { cccd: body.cccd || null } : {}),
      ...(body.email !== undefined ? { email: body.email || null } : {}),
      ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
      ...(body.bankAccount !== undefined ? { bankAccount: body.bankAccount || null } : {}),
      ...(body.bankName !== undefined ? { bankName: body.bankName || null } : {}),
      ...(body.bankHolder !== undefined ? { bankHolder: body.bankHolder || null } : {}),
      ...(body.startDate !== undefined ? { startDate: parseDate(body.startDate) } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.salaryPerSession !== undefined ? { salaryPerSession: Number(body.salaryPerSession) } : {}),
      ...(body.mgmtFeePercent !== undefined ? { mgmtFeePercent: body.mgmtFeePercent } : {}),
      ...(body.note !== undefined ? { note: body.note || null } : {}),
    },
  });
  await logAudit(auth.user.id, "update-staff", { id });
  return ok({ id: staff.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  // Như hệ gốc deletestaff: xóa vai trò lớp + chấm công rồi xóa nhân sự
  // (classTeachers / staffAttendance / teacherTransfers xóa cascade theo FK).
  const existing = await prisma.staff.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy nhân sự", 404);
  await prisma.staff.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-staff", { id });
  return ok({ ok: true });
}
