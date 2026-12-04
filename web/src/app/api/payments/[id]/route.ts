import { prisma } from "@/lib/prisma";
import { fail, fmtDate, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { PAYMENT_METHODS } from "@/lib/constants";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  const body = await readBody<{ amount?: number; date?: string; method?: string; note?: string; invoiceIssued?: boolean }>(req);
  const existing = await prisma.payment.findUnique({ where: { id } });
  if (!existing) return fail("Không tìm thấy khoản đóng", 404);
  // Hình thức đóng chỉ được là 1 trong 3 loại (như POST): chặn ghi "Đóng trễ"
  // hay bất kỳ chuỗi nào khác qua sửa khoản đóng.
  if (body.method !== undefined && !PAYMENT_METHODS.includes(body.method as never)) {
    return fail("Hình thức đóng chỉ được là Tiền mặt, Chuyển khoản hoặc Thầy/Cô", 400);
  }
  const payment = await prisma.payment.update({
    where: { id },
    data: {
      amount: body.amount !== undefined ? Math.round(Number(body.amount)) : existing.amount,
      date: body.date ? parseDate(body.date)! : existing.date,
      method: body.method ?? existing.method,
      note: body.note !== undefined ? body.note || null : existing.note,
      invoiceIssued: body.invoiceIssued !== undefined ? !!body.invoiceIssued : existing.invoiceIssued,
    },
  });
  await logAudit(auth.user.id, "update-payment", { id, amount: payment.amount });
  return ok({ id: payment.id });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const id = Number(params.id);
  // Xóa tuần tự + verify (bài học 23/11: xóa song song có thể mất 1 dòng).
  const deleted = await prisma.payment.delete({ where: { id } }).catch(() => null);
  if (!deleted) return fail("Không tìm thấy khoản đóng", 404);
  const stillThere = await prisma.payment.findUnique({ where: { id } });
  if (stillThere) return fail("Xóa khoản đóng chưa thành công, thử lại", 500);
  await logAudit(auth.user.id, "delete-payment", { id });
  return ok({ deleted: true });
}
