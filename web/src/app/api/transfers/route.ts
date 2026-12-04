import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { hasTransfer } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

function serialize(t: {
  id: number;
  sourceEnrollmentId: number;
  targetEnrollmentId: number | null;
  targetClassId: number | null;
  targetStudentId: number | null;
  targetType: string;
  amount: number;
  date: Date;
  note: string | null;
}) {
  return {
    id: t.id,
    sourceEnrollmentId: t.sourceEnrollmentId,
    targetEnrollmentId: t.targetEnrollmentId,
    targetClassId: t.targetClassId,
    targetStudentId: t.targetStudentId,
    targetType: t.targetType,
    amount: t.amount,
    date: fmtDate(t.date),
    note: t.note ?? "",
  };
}

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const enrollmentId = new URL(req.url).searchParams.get("enrollmentId");
  const rows = await prisma.tuitionTransfer.findMany({
    where: enrollmentId
      ? { OR: [{ sourceEnrollmentId: Number(enrollmentId) }, { targetEnrollmentId: Number(enrollmentId) }] }
      : {},
    orderBy: { date: "asc" },
  });
  return ok(rows.map(serialize));
}

export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    sourceEnrollmentId?: number;
    amount?: number;
    date?: string;
    note?: string;
    targetType?: string;
    targetClassId?: number;
    targetStudentId?: number;
    targetEnrollmentId?: number;
  }>(req);
  const sourceId = Number(body.sourceEnrollmentId);
  const amount = Math.round(Number(body.amount ?? 0));
  if (!sourceId || amount <= 0 || !body.date || !body.targetType) {
    return fail("Thiếu ghi danh nguồn/số tiền/ngày/loại chuyển", 400);
  }
  const source = await prisma.enrollment.findUnique({ where: { id: sourceId } });
  if (!source) return fail("Không tìm thấy ghi danh nguồn", 404);
  // Chỉ chuyển 1 lần: ghi danh đã chuyển đi/đã nhận thì khóa.
  if (await hasTransfer(sourceId)) {
    return fail("Ghi danh này đã chuyển học phí rồi, không được chuyển tiếp", 400);
  }
  if (body.targetEnrollmentId && (await hasTransfer(Number(body.targetEnrollmentId)))) {
    return fail("Ghi danh nhận đã tham gia chuyển học phí rồi", 400);
  }

  let targetEnrollmentId: number | null = body.targetEnrollmentId ? Number(body.targetEnrollmentId) : null;
  let targetStudentId: number | null = body.targetStudentId ? Number(body.targetStudentId) : null;

  const transfer = await prisma.$transaction(async (tx) => {
    if (body.targetType === "class") {
      if (!body.targetClassId) throw new Error("Thiếu lớp nhận");
      // Ghi danh cũ → "Chuyển lớp" + endDate = ngày chuyển; tạo ghi danh mới.
      await tx.enrollment.update({
        where: { id: sourceId },
        data: { status: "Chuyển lớp", endDate: parseDate(body.date)! },
      });
      const created = await tx.enrollment.create({
        data: {
          studentId: source.studentId,
          classId: Number(body.targetClassId),
          startDate: parseDate(body.date)!,
          endDate: null,
          status: "Đang học",
          note: `Chuyển từ ghi danh #${sourceId}`,
        },
      });
      targetEnrollmentId = created.id;
      targetStudentId = source.studentId;
    } else if (body.targetType === "student") {
      if (!targetStudentId && !targetEnrollmentId) throw new Error("Thiếu học sinh nhận");
      if (targetEnrollmentId) {
        const te = await tx.enrollment.findUnique({ where: { id: targetEnrollmentId } });
        if (te) targetStudentId = te.studentId;
      } else if (targetStudentId && body.targetClassId) {
        const created = await tx.enrollment.create({
          data: {
            studentId: targetStudentId,
            classId: Number(body.targetClassId),
            startDate: parseDate(body.date)!,
            endDate: null,
            status: "Đang học",
            note: `Nhận chuyển từ ghi danh #${sourceId}`,
          },
        });
        targetEnrollmentId = created.id;
      }
      // Nguồn cũng dừng lại (tiền đã chuyển đi) nhưng giữ trạng thái Đang học
      // trừ khi chuyển sang lớp khác (đã xử lý ở nhánh class).
    } else {
      throw new Error("targetType chỉ là class hoặc student");
    }
    return tx.tuitionTransfer.create({
      data: {
        sourceEnrollmentId: sourceId,
        targetEnrollmentId,
        targetClassId: body.targetClassId ? Number(body.targetClassId) : null,
        targetStudentId,
        targetType: body.targetType,
        amount,
        date: parseDate(body.date)!,
        note: body.note ?? null,
      },
    });
  }).catch((e: Error) => {
    if (e.message.startsWith("Thiếu") || e.message.startsWith("targetType")) return null;
    throw e;
  });
  if (!transfer) return fail("Thiếu thông tin bên nhận", 400);
  await logAudit(auth.user.id, "create-transfer", { id: transfer.id, sourceId, amount });
  return ok(serialize(transfer), 201);
}
