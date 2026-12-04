import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";
import { derivedSubjects, subjectToArray } from "@/lib/staffSubjects";

export const dynamic = "force-dynamic";

type StaffRow = {
  id: number;
  name: string;
  role: string;
  subjects: unknown;
  cccd: string | null;
  email: string | null;
  phone: string | null;
  bankAccount: string | null;
  bankName: string | null;
  bankHolder: string | null;
  startDate: Date | null;
  status: string;
  salaryPerSession: number;
  mgmtFeePercent: number | null;
  note: string | null;
};

function serialize(s: StaffRow, classSubjects: (string | null | undefined)[] = []) {
  return {
    id: s.id,
    name: s.name,
    role: s.role,
    subjects: derivedSubjects(s.subjects, classSubjects),
    cccd: s.cccd ?? "",
    email: s.email ?? "",
    phone: s.phone ?? "",
    bankAccount: s.bankAccount ?? "",
    bankName: s.bankName ?? "",
    bankHolder: s.bankHolder ?? "",
    startDate: fmtDate(s.startDate),
    status: s.status,
    salaryPerSession: s.salaryPerSession,
    mgmtFeePercent: s.mgmtFeePercent,
    note: s.note ?? "",
  };
}

export async function GET() {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  const [rows, classTeachers, slots] = await Promise.all([
    prisma.staff.findMany({ orderBy: { id: "asc" } }),
    prisma.classTeacher.findMany({ include: { class: { select: { subject: true } } } }),
    prisma.classSlot.findMany({ include: { class: { select: { subject: true } } } }),
  ]);
  const subjectsByStaff = new Map<number, string[]>();
  const addSubject = (staffId: number, subject: string | null) => {
    if (!subject) return;
    const list = subjectsByStaff.get(staffId) ?? [];
    if (!list.includes(subject)) list.push(subject);
    subjectsByStaff.set(staffId, list);
  };
  for (const t of classTeachers) addSubject(t.staffId, t.class.subject);
  for (const s of slots) {
    if (s.teacherId != null) addSubject(s.teacherId, s.class.subject);
  }
  return ok(rows.map((s) => serialize(s, subjectsByStaff.get(s.id) ?? [])));
}

export async function POST(req: Request) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  bustReadCache();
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
  if (!body.name) return fail("Thiếu tên nhân sự", 400);
  const subjects = subjectToArray(body.subject) ?? body.subjects ?? [];
  const staff = await prisma.staff.create({
    data: {
      name: body.name,
      role: body.role ?? "Giáo viên",
      subjects,
      cccd: body.cccd ?? null,
      email: body.email ?? null,
      phone: body.phone ?? null,
      bankAccount: body.bankAccount ?? null,
      bankName: body.bankName ?? null,
      bankHolder: body.bankHolder ?? null,
      startDate: parseDate(body.startDate),
      status: body.status ?? "Đang làm việc",
      salaryPerSession: Number(body.salaryPerSession ?? 0),
      mgmtFeePercent: body.mgmtFeePercent ?? null,
      note: body.note ?? null,
    },
  });
  await logAudit(auth.user.id, "create-staff", { id: staff.id, name: staff.name });
  return ok(serialize(staff), 201);
}
