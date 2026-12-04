import { prisma } from "@/lib/prisma";
import { ok, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* Tổng tiền đã thu TOÀN BỘ (mọi tháng) — số liệu tổng thể như web gốc.
   Chỉ đọc: một aggregate + một groupBy, không tải từng khoản đóng.
   Trả về { totalAmount, totalCount, byMethod: [{ method, amount, count }] }. */
export async function GET() {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const [groups, total] = await Promise.all([
    prisma.payment.groupBy({
      by: ["method"],
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);
  return ok({
    totalAmount: total._sum.amount ?? 0,
    totalCount: total._count._all,
    byMethod: groups.map((g) => ({
      method: g.method,
      amount: g._sum.amount ?? 0,
      count: g._count._all,
    })),
  });
}
