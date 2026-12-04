import { prisma } from "@/lib/prisma";
import { fail, ok, requireAuth, addMonths, monthRange, parseDate } from "@/lib/auth";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY } from "@/lib/ledger";
import { heldSessions, teacherSalaryFor, tasOf, type ClassTeacherLite } from "@/lib/classSessions";
import { getCached } from "@/lib/cache";

export const dynamic = "force-dynamic";

/**
 * Báo cáo tháng — đúng hình thức hệ gốc (getmonthlyreport trong
 * server/src/actions.ts): 10 chỉ tiêu, chi phí chung, bảng theo lớp
 * (Lớp / Loại hình / Buổi / Học phí phải thu / Đã thu trong tháng).
 *
 * Cơ sở tính: HỌC PHÍ PHẢI THU (tổng học phí phải đóng trong tháng, kể cả
 * phần chưa thu) — khác báo cáo Word vốn tính theo tiền đã thu thật.
 *
 * LỆCH HỆ GỐC (giữ nguyên theo yêu cầu — các số đã chốt không được đổi):
 * tiền phòng trong báo cáo này lấy theo B4 (tổng tiền phòng tháng dương lịch
 * trước VAT, mọi lớp) thay vì hệ gốc (chỉ lớp liên kết, gồm VAT 10%):
 *  - roomFees = tổng tiền phòng B4 (trước VAT) thay vì phòng liên kết gồm VAT.
 *  - selfOpenedRoomCost = tiền phòng lớp tự mở trước VAT (B2) thay vì gồm VAT.
 * Hệ quả trên số đã chốt: doanh thu cao hơn hệ gốc 1.300.000đ (T10),
 * 2.740.000đ (T11), 1.950.000đ (T12); lợi nhuận gộp/ròng cao hơn 1.800.000đ
 * (T10), 3.400.000đ (T11), 2.550.000đ (T12). Mọi chỉ tiêu còn lại tính đúng
 * công thức hệ gốc (phí quản lý theo tỉ lệ buổi dạy từng giáo viên, lương
 * GV/TA theo buổi, học phí từ sổ học phí).
 */
export async function GET(req: Request) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  if (!/^\d{4}-\d{2}$/.test(month)) return fail("Tháng không hợp lệ", 400);

  const data = await getCached(`report:${month}`, async () => {
    const [classes, expenses, staffList] = await Promise.all([
      prisma.class.findMany({
        include: {
          slots: true,
          teachers: { include: { staff: true } },
          enrollments: { include: { class: { include: { slots: true } } } },
        },
      }),
      prisma.expense.findMany({ where: { month }, orderBy: { id: "asc" } }),
      prisma.staff.findMany(),
    ]);
    // Đã thu trong tháng: khoản đóng có ngày trong tháng, theo ghi danh của lớp.
    const { from } = monthRange(month);
    const nextMonth = addMonths(month, 1);
    const payments = await prisma.payment.findMany({
      where: {
        date: { gte: parseDate(from)!, lt: parseDate(`${nextMonth}-01`)! },
      },
      select: { enrollmentId: true, amount: true },
    });

    const staffById = new Map(staffList.map((s) => [s.id, s]));
    const ctx = createLedgerContext();
    const classIdByEnrollment = new Map<number, number>();
    for (const cls of classes) {
      for (const e of cls.enrollments) classIdByEnrollment.set(e.id, cls.id);
    }
    const collectedByClass = new Map<number, number>();
    for (const p of payments) {
      const classId = classIdByEnrollment.get(p.enrollmentId);
      if (classId == null) continue;
      collectedByClass.set(classId, (collectedByClass.get(classId) ?? 0) + p.amount);
    }

    let selfOpenedTuition = 0;
    let mgmtFees = 0;
    let roomFees = 0;
    let soTeacher = 0;
    let soTa = 0;
    let soRoom = 0;
    const perClass: {
      classId: number;
      className: string;
      type: string;
      sessions: number;
      tuitionDue: number;
      collected: number;
    }[] = [];

    // Lớp độc lập nên tính song song có giới hạn; cộng dồn số nguyên nên thứ
    // tự tính không ảnh hưởng kết quả; mọi con số giữ nguyên.
    const rows = await mapLimit(
      [...classes].sort((a, b) => a.id - b.id),
      LEDGER_CONCURRENCY,
      async (cls) => {
        const teachers: ClassTeacherLite[] = cls.teachers.map((t) => ({
          id: t.id,
          staffId: t.staffId,
          role: t.role,
          salaryPerSession: t.salaryPerSession,
        }));
        const sessions = await heldSessions(cls, teachers, month, ctx);
        const ledgers = await mapLimit(cls.enrollments, LEDGER_CONCURRENCY, (enr) =>
          buildLedger(enr as never, [month], ctx),
        );
        let tuitionDue = 0;
        for (const ledger of ledgers) tuitionDue += ledger.months[0]?.due ?? 0;
        const roomExVat = sessions
          .filter((s) => !s.isOnline)
          .reduce((sum, s) => sum + s.price, 0);
        const teacherCost = sessions.reduce(
          (sum, s) =>
            sum +
            teacherSalaryFor(
              teachers,
              s.teacherId != null ? (staffById.get(s.teacherId) ?? null) : null,
              s.teacherId,
            ),
          0,
        );
        const taCost =
          sessions.length * tasOf(teachers).reduce((sum, t) => sum + t.salaryPerSession, 0);
        // Phí quản lý: từng giáo viên (khác Trợ giảng) theo tỉ lệ buổi dạy.
        let classMgmtFee = 0;
        if (cls.type !== "Tự mở") {
          for (const t of teachers) {
            if (t.role === "Trợ giảng") continue;
            const fee = staffById.get(t.staffId)?.mgmtFeePercent ?? 0;
            if (fee <= 0) continue;
            const taught = sessions.filter((s) => s.teacherId === t.staffId).length;
            const share = sessions.length > 0 ? taught / sessions.length : 0;
            classMgmtFee += Math.round(tuitionDue * share * (fee / 100));
          }
        }
        return {
          cls,
          sessions: sessions.length,
          tuitionDue,
          collected: collectedByClass.get(cls.id) ?? 0,
          roomExVat,
          teacherCost,
          taCost,
          classMgmtFee,
        };
      },
    );

    for (const r of rows) {
      const isSelfOpened = r.cls.type === "Tự mở";
      if (isSelfOpened) {
        selfOpenedTuition += r.tuitionDue;
        soTeacher += r.teacherCost;
        soTa += r.taCost;
        soRoom += r.roomExVat;
      } else {
        mgmtFees += r.classMgmtFee;
      }
      // Tiền phòng doanh thu: tổng B4 (mọi lớp, trước VAT) — xem ghi chú đầu file.
      roomFees += r.roomExVat;
      perClass.push({
        classId: r.cls.id,
        className: r.cls.name,
        type: isSelfOpened ? "tu_mo" : "lien_ket",
        sessions: r.sessions,
        tuitionDue: r.tuitionDue,
        collected: r.collected,
      });
    }

    const grossRevenue = selfOpenedTuition + mgmtFees + roomFees;
    const grossProfit = grossRevenue - soTeacher - soTa - soRoom;
    const commonCosts = expenses.reduce((s, e) => s + e.amount, 0);

    return {
      month,
      selfOpenedTuition,
      mgmtFees,
      roomFees,
      grossRevenue,
      selfOpenedTeacherCost: soTeacher,
      selfOpenedTaCost: soTa,
      selfOpenedRoomCost: soRoom,
      grossProfit,
      commonCosts,
      netProfit: grossProfit - commonCosts,
      // Chi phí chung hệ gốc chỉ có nội dung (note); cột name của DB mới giữ
      // nội dung đó ở dòng đã seed nên lấy note || name để hiển thị.
      expenses: expenses.map((e) => ({ id: e.id, amount: e.amount, note: e.note || e.name })),
      perClass,
    };
  });

  return ok(data);
}
