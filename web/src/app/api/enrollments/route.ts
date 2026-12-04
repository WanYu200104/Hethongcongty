import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { hasTransfer } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    studentId?: number;
    classId?: number;
    startDate?: string | null;
    endDate?: string | null;
    reservedFrom?: string | null;
    status?: string;
    note?: string;
  }>(req);
  if (!body.studentId || !body.classId) return fail("Thiếu học sinh hoặc lớp", 400);
  const enr = await prisma.enrollment.create({
    data: {
      studentId: Number(body.studentId),
      classId: Number(body.classId),
      startDate: parseDate(body.startDate),
      endDate: parseDate(body.endDate),
      reservedFrom: parseDate(body.reservedFrom),
      status: body.status ?? "Đang học",
      note: body.note ?? null,
    },
  });
  await logAudit(auth.user.id, "create-enrollment", { id: enr.id });
  return ok({ id: enr.id }, 201);
}
