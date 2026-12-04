import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("staff");
  if (!auth.user) return auth.response!;
  const staff = await prisma.staff.findUnique({
    where: { id: Number(params.id) },
    include: { classTeachers: { include: { class: true } } },
  });
  if (!staff) return fail("Không tìm thấy nhân sự", 404);
  return ok({
    id: staff.id,
    name: staff.name,
    role: staff.role,
    subjects: Array.isArray(staff.subjects) ? (staff.subjects as string[]) : [],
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
    classes: staff.classTeachers.map((t) => ({ classId: t.classId, className: t.class.name, role: t.role })),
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
  const staff = await prisma.staff.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.role !== undefined ? { role: body.role } : {}),
      ...(body.subjects !== undefined ? { subjects: body.subjects } : {}),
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
  const linked = await prisma.classTeacher.count({ where: { staffId: id } });
  if (linked > 0) return fail("Nhân sự còn dạy/hỗ trợ lớp, không thể xóa", 400);
  await prisma.staff.delete({ where: { id } }).catch(() => null);
  await logAudit(auth.user.id, "delete-staff", { id });
  return ok({ deleted: true });
}
