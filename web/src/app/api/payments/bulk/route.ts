import { prisma } from "@/lib/prisma";
import { fail, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { PAYMENT_METHODS } from "@/lib/constants";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

// Nhập khoản đóng hàng loạt theo tên học sinh + tên lớp (dùng ở trang
// Thống kê học phí; hồ sơ học sinh gốc không có form này).
export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    lines?: { studentName?: string; className?: string; amount?: number; method?: string; note?: string; date?: string }[];
  }>(req);
  const lines = body.lines ?? [];
  if (!lines.length) return fail("Không có dòng nào để nhập", 400);
  const created: { studentName: string; className: string; amount: number; paymentId: number }[] = [];
  const errors: { studentName: string; className: string; reason: string }[] = [];
  for (const line of lines) {
    if (!PAYMENT_METHODS.includes(line.method as never)) {
      errors.push({ studentName: line.studentName ?? "", className: line.className ?? "", reason: "Hình thức đóng không hợp lệ" });
      continue;
    }
    const studentName = (line.studentName ?? "").trim();
    const className = (line.className ?? "").trim();
    const enrollment = await prisma.enrollment.findFirst({
      where: {
        student: { name: { equals: studentName, mode: "insensitive" } },
        class: { name: { equals: className, mode: "insensitive" } },
        status: "Đang học",
      },
      orderBy: { id: "asc" },
    });
    if (!enrollment) {
      errors.push({ studentName, className, reason: "Không tìm thấy ghi danh đang học" });
      continue;
    }
    const payment = await prisma.payment.create({
      data: {
        enrollmentId: enrollment.id,
        amount: Math.round(Number(line.amount)),
        date: parseDate(line.date) ?? new Date(),
        method: line.method!,
        note: line.note ?? null,
      },
    });
    created.push({ studentName, className, amount: payment.amount, paymentId: payment.id });
  }
  await logAudit(auth.user.id, "bulk-payments", { created: created.length, errors: errors.length });
  return ok({ created, errors });
}
