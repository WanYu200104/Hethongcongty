import { prisma } from "@/lib/prisma";
import { fail, ok, readBody, requireAuth, addMonths, monthOf, fmtDate } from "@/lib/auth";
import { buildLedger, createLedgerContext } from "@/lib/ledger";
import { logAudit } from "@/lib/audit";
import { bustReadCache } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month");
  if (!month) return fail("Thiếu tháng", 400);
  const row = await prisma.classMonthSetting.findUnique({
    where: { classId_month: { classId: Number(params.id), month } },
  });
  return ok({ price: row ? row.pricePerSession : null });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireAuth("classes");
  if (!auth.user) return auth.response!;
  bustReadCache();
  const body = await readBody<{ month?: string; price?: number | null; preview?: boolean }>(req);
  if (!body.month) return fail("Thiếu tháng", 400);
  const classId = Number(params.id);
  if (body.price != null && !(body.price > 0)) {
    return fail("Học phí của tháng phải lớn hơn 0. Muốn quay lại giá mặc định của lớp thì xóa giá riêng của tháng.", 400);
  }

  // Xem trước tác động khi đặt giá riêng cho một tháng đã qua (gốc:
  // previewmonthprice): số học sinh bị ảnh hưởng và tổng nợ trước/sau.
  if (body.preview) {
    const price = Number(body.price);
    const month = body.month;
    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { defaultTuitionPerSession: true },
    });
    if (!cls) return fail("Không tìm thấy lớp", 404);
    const enrollments = await prisma.enrollment.findMany({
      where: { classId },
      include: { class: { include: { slots: true } }, discounts: true },
    });
    const ctx = createLedgerContext();
    let studentsAffected = 0;
    let dueBefore = 0;
    let dueAfter = 0;
    let debtBefore = 0;
    let debtAfter = 0;
    for (const enr of enrollments) {
      const startMonth = enr.startDate ? monthOf(fmtDate(enr.startDate)!) : month;
      const months: string[] = [];
      let cur = startMonth <= month ? startMonth : month;
      while (cur <= month) {
        months.push(cur);
        cur = addMonths(cur, 1);
      }
      const ledger = await buildLedger(enr as never, months, ctx);
      const ml = ledger.months[ledger.months.length - 1];
      if (!ml) continue;
      if (ml.sessions > 0) studentsAffected += 1;
      dueBefore += ml.due;
      debtBefore += ml.debt;
      // Giá mới: tính lại giảm giá theo cùng quy tắc của sổ (percent /
      // amount / free_sessions), phân bổ FIFO từ tiền còn lại trước tháng.
      const grossNew = ml.sessions * price;
      let discountNew = 0;
      for (const d of enr.discounts) {
        if (month < d.startMonth) continue;
        if (d.endMonth && month > d.endMonth) continue;
        if (d.kind === "percent") discountNew += Math.round((grossNew * d.value) / 100);
        else if (d.kind === "amount") discountNew += d.value;
        else if (d.kind === "free_sessions") discountNew += Math.min(d.value, ml.sessions) * price;
      }
      discountNew = Math.min(discountNew, grossNew);
      const dueNew = grossNew - discountNew;
      const allocatedBefore = ledger.months.slice(0, -1).reduce((s, m) => s + m.allocated, 0);
      const remaining = Math.max(0, ledger.totalPaid - allocatedBefore);
      const allocatedNew = Math.min(dueNew, remaining);
      dueAfter += dueNew;
      debtAfter += dueNew - allocatedNew;
    }
    return ok({ studentsAffected, debtBefore, debtAfter, dueBefore, dueAfter });
  }

  if (body.price == null) {
    await prisma.classMonthSetting.delete({ where: { classId_month: { classId, month: body.month } } }).catch(() => null);
    await logAudit(auth.user.id, "delete-month-price", { classId, month: body.month });
    return ok({ price: null });
  }
  const row = await prisma.classMonthSetting.upsert({
    where: { classId_month: { classId, month: body.month } },
    update: { pricePerSession: Number(body.price) },
    create: { classId, month: body.month, pricePerSession: Number(body.price) },
  });
  await logAudit(auth.user.id, "set-month-price", { classId, month: body.month, price: row.pricePerSession });
  return ok({ price: row.pricePerSession });
}
