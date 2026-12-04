import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthRange, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";
import { generateSessions } from "@/lib/ledger";

export const dynamic = "force-dynamic";

/* Chấm công tháng cho giáo viên và trợ giảng — như hệ gốc getstaffattendance:
   ô có buổi dạy theo lịch được điền sẵn "present"; lương tạm tính theo lương
   từng lớp (GV: lương trong classTeachers, dự phòng lương hồ sơ; TG: lương TG
   của lớp, dự phòng lương TG mặc định), chỉ tính khi trạng thái là
   present/online/makeup. */
export async function GET(req: Request) {
  const auth = await requireAuth("staffAttendance");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  const { from, to } = monthRange(month);
  const days: { date: string; weekday: number; day: number }[] = [];
  const cur = parseDate(from)!;
  const end = parseDate(to)!;
  while (cur <= end) {
    const date = fmtDate(cur)!;
    const js = cur.getUTCDay();
    days.push({ date, weekday: js === 0 ? 7 : js, day: cur.getUTCDate() });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  const [staffList, classes, marks] = await Promise.all([
    prisma.staff.findMany({ orderBy: { id: "asc" } }),
    prisma.class.findMany({ include: { slots: true, teachers: true } }),
    prisma.staffAttendance.findMany({
      where: { date: { gte: parseDate(from)!, lte: parseDate(to)! } },
    }),
  ]);
  const attMap = new Map(marks.map((a) => [`${a.staffId}|${fmtDate(a.date)}`, a.status]));
  const staffById = new Map(staffList.map((x) => [x.id, x]));

  // Buổi đã diễn ra trong tháng (không hủy, không lễ) của mọi lớp, gộp theo
  // (nhân sự, ngày): số buổi + lương. GV hiệu lực của buổi = dạy thay
  // (override) nếu có, không thì giáo viên của slot (slot.teacherId);
  // buổi bù/thêm (extra/makeup) lấy teacherId của chính override đó.
  type DayEntry = { sessions: number; salary: number };
  const byStaffDate = new Map<string, DayEntry>();
  const add = (staffId: number | null, date: string, amount: number) => {
    if (staffId == null) return;
    const key = `${staffId}|${date}`;
    const cur = byStaffDate.get(key) ?? { sessions: 0, salary: 0 };
    cur.sessions += 1;
    cur.salary += amount;
    byStaffDate.set(key, cur);
  };
  for (const cls of classes) {
    const sessions = (await generateSessions(cls, month)).filter((s) => !s.isCancelled);
    const slotById = new Map(cls.slots.map((s) => [s.id, s]));
    const teacherPay = new Map<number, number>();
    const taPay = new Map<number, number>();
    for (const t of cls.teachers) {
      if (t.role === "Trợ giảng") taPay.set(t.staffId, t.salaryPerSession);
      else teacherPay.set(t.staffId, t.salaryPerSession);
    }
    for (const s of sessions) {
      const isExtra = s.overrideKinds.includes("extra") || s.overrideKinds.includes("makeup");
      const slotTeacher = slotById.get(s.classSessionId)?.teacherId ?? null;
      const effectiveTeacher = isExtra ? s.teacherId : (s.teacherId ?? slotTeacher);
      if (effectiveTeacher != null) {
        add(
          effectiveTeacher,
          s.date,
          teacherPay.get(effectiveTeacher) ?? staffById.get(effectiveTeacher)?.salaryPerSession ?? 0,
        );
      }
      for (const [taId, pay] of taPay) {
        if (taId === effectiveTeacher) continue;
        add(taId, s.date, pay);
      }
    }
  }

  const rows = staffList.map((st) => {
    let totalSessions = 0;
    let salary = 0;
    const cells = days.map((d) => {
      const entry = byStaffDate.get(`${st.id}|${d.date}`);
      const derived = entry != null && entry.sessions > 0 ? "present" : "";
      const status = attMap.get(`${st.id}|${d.date}`) ?? derived;
      if ((status === "present" || status === "online" || status === "makeup") && entry) {
        totalSessions += entry.sessions;
        salary += entry.salary;
      }
      return { date: d.date, status, derived };
    });
    return { staffId: st.id, name: st.name, role: st.role, cells, totalSessions, salary };
  });
  return ok({ month, days, rows });
}

export async function POST(req: Request) {
  const auth = await requireAuth("staffAttendance");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ staffId?: number; date?: string; status?: string; note?: string }>(req);
  if (!body.staffId || !body.date) return fail("Thiếu nhân sự/ngày", 400);
  const staff = await prisma.staff.findUnique({ where: { id: Number(body.staffId) } });
  if (!staff) return fail("Không tìm thấy nhân sự", 404);
  const status = body.status ?? "";
  // 'none' / rỗng = xóa ghi nhận tay (hệ gốc setstaffattendance).
  if (status === "none" || status === "") {
    await prisma.staffAttendance.deleteMany({
      where: { staffId: staff.id, date: parseDate(body.date)! },
    });
    await logAudit(auth.user.id, "delete-staff-attendance", { staffId: staff.id, date: body.date });
    return ok({ saved: true });
  }
  await prisma.staffAttendance.upsert({
    where: { staffId_date: { staffId: staff.id, date: parseDate(body.date)! } },
    update: { status, note: body.note ?? "" },
    create: { staffId: staff.id, date: parseDate(body.date)!, status, note: body.note ?? "" },
  });
  await logAudit(auth.user.id, "save-staff-attendance", { staffId: staff.id, date: body.date });
  return ok({ saved: true });
}
