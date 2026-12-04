import { prisma } from "@/lib/prisma";
import { ok, requireAuth } from "@/lib/auth";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();

  const enrollments = await prisma.enrollment.findMany({
    include: {
      student: true,
      class: { include: { slots: true } },
      payments: { orderBy: { date: "asc" } },
    },
  });

  // Tối ưu tốc độ: các ghi danh độc lập nên tính song song có giới hạn
  // (mapLimit), dùng chung LedgerContext để khỏi truy vấn trùng buổi học /
  // giá tháng của cùng một lớp. Kết quả và thứ tự hàng không đổi.
  const ctx = createLedgerContext();
  const rows = (
    await mapLimit(enrollments, LEDGER_CONCURRENCY, async (enr) => {
      const ledger = await buildLedger(enr as never, [month], ctx);
      const ml = ledger.months[0];
      if (!ml) return null;
      // Chỉ liệt kê ghi danh có phát sinh trong tháng (phải đóng hoặc đã phân bổ).
      if (ml.due === 0 && ml.allocated === 0) return null;
      // Hình thức: phân bổ FIFO các khoản đóng của ghi danh vào tháng này.
      const methods: Record<string, number> = {};
      let remaining = ml.allocated;
      for (const p of enr.payments) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, p.amount);
        methods[p.method] = (methods[p.method] ?? 0) + take;
        remaining -= take;
      }
      return {
        studentId: enr.studentId,
        code: enr.student.code,
        studentName: enr.student.name,
        className: enr.class.name,
        due: ml.due,
        paid: ml.allocated,
        debt: ml.debt,
        methods,
      };
    })
  ).filter((r): r is NonNullable<typeof r> => r !== null);

  // Tổng toàn hệ thống trong tháng theo ngày đóng thực tế.
  let totalAmount = 0;
  let totalCount = 0;
  const byMethodMap = new Map<string, { method: string; count: number; amount: number }>();
  const allPayments = await prisma.payment.findMany();
  for (const p of allPayments) {
    if (p.date.toISOString().slice(0, 7) !== month) continue;
    totalAmount += p.amount;
    totalCount += 1;
    const cur = byMethodMap.get(p.method) ?? { method: p.method, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += p.amount;
    byMethodMap.set(p.method, cur);
  }

  return ok({
    month,
    totalAmount,
    totalCount,
    byMethod: [...byMethodMap.values()],
    rows,
  });
}
