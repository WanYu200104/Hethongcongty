import { prisma } from "@/lib/prisma";
import { fail, fmtDate, monthRange, ok, parseDate, readBody, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { PAYMENT_METHODS } from "@/lib/constants";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  const url = new URL(req.url);
  const month = url.searchParams.get("month");
  const method = url.searchParams.get("method");
  const classId = url.searchParams.get("classId");
  const q = (url.searchParams.get("q") ?? "").trim();
  const payments = await prisma.payment.findMany({
    where: {
      ...(method ? { method } : {}),
      ...(month
        ? (() => {
            const r = monthRange(month);
            return { date: { gte: parseDate(r.from)!, lte: parseDate(r.to)! } };
          })()
        : {}),
      ...(classId ? { enrollment: { classId: Number(classId) } } : {}),
      ...(q ? { enrollment: { student: { name: { contains: q, mode: "insensitive" } } } } : {}),
    },
    include: { enrollment: { include: { student: true, class: true } } },
    orderBy: { date: "asc" },
    take: 2000,
  });
  // Lọc tháng chính xác bằng chuỗi (tránh lệch ngày cuối tháng do lt trên).
  const rows = payments
    .filter((p) => !month || fmtDate(p.date)?.startsWith(month))
    .map((p) => ({
      id: p.id,
      enrollmentId: p.enrollmentId,
      studentName: p.enrollment.student.name,
      className: p.enrollment.class.name,
      amount: p.amount,
      date: fmtDate(p.date),
      method: p.method,
      note: p.note ?? "",
    }));
  return ok(rows);
}

export async function POST(req: Request) {
  const auth = await requireAuth("tuitionStats");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{
    enrollmentId?: number;
    amount?: number;
    date?: string;
    method?: string;
    note?: string;
  }>(req);
  if (!body.enrollmentId || !body.amount || !body.date) return fail("Thiếu ghi danh/số tiền/ngày", 400);
  if (!PAYMENT_METHODS.includes(body.method as never)) {
    return fail("Hình thức đóng chỉ được là Tiền mặt, Chuyển khoản hoặc Thầy/Cô", 400);
  }
  const enr = await prisma.enrollment.findUnique({ where: { id: Number(body.enrollmentId) } });
  if (!enr) return fail("Không tìm thấy ghi danh", 404);
  const payment = await prisma.payment.create({
    data: {
      enrollmentId: enr.id,
      amount: Math.round(Number(body.amount)),
      date: parseDate(body.date)!,
      method: body.method!,
      note: body.note ?? null,
    },
  });
  await logAudit(auth.user.id, "create-payment", { id: payment.id, enrollmentId: enr.id, amount: payment.amount });
  return ok({ id: payment.id }, 201);
}
