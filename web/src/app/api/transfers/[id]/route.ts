import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { buildLedger } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{
    amount?: number;
    date?: string;
    note?: string;
    targetEnrollmentId?: number | null;
    targetClassId?: number | null;
    targetStudentId?: number | null;
  }>(req);
  const existing = await prisma.tuitionTransfer.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy khoản chuyển", 404);
  // Sửa amount/receiver/date/note — hạch toán 2 bên tự tính lại từ bản ghi
  // (ledger suy từ tuition_transfers nên không cần ghi bù).
  const updated = await prisma.tuitionTransfer.update({
    where: { id },
    data: {
      amount: body.amount !== undefined ? Math.round(Number(body.amount)) : existing.amount,
      date: body.date ? parseDate(body.date)! : existing.date,
      note: body.note !== undefined ? body.note || null : existing.note,
      targetEnrollmentId: body.targetEnrollmentId !== undefined ? body.targetEnrollmentId : existing.targetEnrollmentId,
      targetClassId: body.targetClassId !== undefined ? body.targetClassId : existing.targetClassId,
      targetStudentId: body.targetStudentId !== undefined ? body.targetStudentId : existing.targetStudentId,
    },
  });
  await logAudit(auth.user.id, "update-transfer", { id, amount: updated.amount });
  return ok({ id: updated.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const transfer = await prisma.tuitionTransfer.findUnique({ where: { id } });
  if (!transfer) return fail("Không tìm thấy khoản chuyển", 404);

  // Bên nhận đã dùng một phần tiền? = phần tiền chuyển đã phân bổ vào các tháng
  // của ghi danh nhận (ledger allocated vượt quá tiền đóng trực tiếp của em đó).
  let usedAmount = 0;
  let warning: string | null = null;
  if (transfer.targetEnrollmentId) {
    const target = await prisma.enrollment.findUnique({
      where: { id: transfer.targetEnrollmentId },
      include: { class: { include: { slots: true } }, payments: true },
    });
    if (target) {
      const ledger = await buildLedger(target as never);
      const directPaid = target.payments.reduce((s, p) => s + p.amount, 0);
      const allocatedTotal = ledger.months.reduce((s, m) => s + m.allocated, 0);
      // Tiền chuyển đã dùng = phần allocated vượt quá tiền đóng trực tiếp.
      usedAmount = Math.max(0, Math.min(transfer.amount, allocatedTotal - directPaid));
      if (usedAmount > 0) {
        warning = `Bên nhận đã dùng ${usedAmount.toLocaleString("vi-VN")}đ trong số tiền chuyển; khoản chuyển vẫn được hoàn tác nhưng số tiền này sẽ thành nợ của bên nhận.`;
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.tuitionTransfer.delete({ where: { id } });
    // Khôi phục trạng thái nguồn nếu ghi danh nguồn đang "Chuyển lớp" vì lần này.
    const source = await tx.enrollment.findUnique({ where: { id: transfer.sourceEnrollmentId } });
    if (source && source.status === "Chuyển lớp") {
      await tx.enrollment.update({
        where: { id: source.id },
        data: { status: "Đang học", endDate: null },
      });
    }
    // Xóa ghi danh nhận được tạo bởi lần chuyển này nếu chưa có đóng tiền/điểm danh.
    if (transfer.targetEnrollmentId && transfer.targetType === "class") {
      const target = await tx.enrollment.findUnique({
        where: { id: transfer.targetEnrollmentId },
        include: { payments: true, attendance: true },
      });
      if (target && target.payments.length === 0 && target.attendance.length === 0) {
        await tx.enrollment.delete({ where: { id: target.id } });
      }
    }
  });
  await logAudit(auth.user.id, "delete-transfer", { id, usedAmount });
  return ok({ deleted: true, usedAmount, warning });
}
