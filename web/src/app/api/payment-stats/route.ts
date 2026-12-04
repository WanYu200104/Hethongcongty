import { prisma } from "@/lib/prisma";
import { addMonths, ok, requireAuth } from "@/lib/auth";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { getCached } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();

  const data = await getCached(`payment-stats:${month}`, async () => {
    // Lọc tháng bằng DB (gte/lt theo UTC — đúng tập hợp với cách lọc JS cũ
    // `date.toISOString().slice(0, 7) === month`) thay vì tải toàn bộ khoản
    // đóng rồi lọc ở JS; ghi danh chỉ lấy đúng cột dùng tới (select).
    const monthStart = new Date(`${month}-01T00:00:00.000Z`);
    const monthEnd = new Date(`${addMonths(month, 1)}-01T00:00:00.000Z`);
    const [enrollments, monthPayments] = await Promise.all([
      prisma.enrollment.findMany({
        select: {
          id: true,
          studentId: true,
          classId: true,
          startDate: true,
          endDate: true,
          status: true,
          student: { select: { code: true, name: true } },
          class: {
            select: {
              id: true,
              name: true,
              defaultTuitionPerSession: true,
              slots: {
                select: { id: true, weekday: true, startTime: true, endTime: true, roomId: true, price: true },
              },
            },
          },
          payments: { select: { amount: true, method: true }, orderBy: { date: "asc" } },
        },
      }),
      prisma.payment.findMany({
        where: { date: { gte: monthStart, lt: monthEnd } },
        select: { amount: true, method: true },
      }),
    ]);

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
    for (const p of monthPayments) {
      totalAmount += p.amount;
      totalCount += 1;
      const cur = byMethodMap.get(p.method) ?? { method: p.method, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += p.amount;
      byMethodMap.set(p.method, cur);
    }

    return {
      month,
      totalAmount,
      totalCount,
      byMethod: [...byMethodMap.values()],
      rows,
    };
  });

  return ok(data);
}
