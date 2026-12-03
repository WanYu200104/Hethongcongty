import { prisma } from "@/lib/prisma";
import { fail, ok, requireAuth } from "@/lib/auth";
import { buildLedger } from "@/lib/ledger";
import { computeAcceptance } from "@/lib/acceptance";
import { computeSettlement } from "@/lib/settlement";
import { getSettingNum } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Báo cáo tháng — cơ sở tính: HỌC PHÍ PHẢI THU (khác báo cáo Word vốn tính
 * theo tiền đã thu thật — H4; UI phải ghi rõ cơ sở này).
 * grossRevenue = phí quản lý (lớp liên kết) + học phí lớp tự mở phải thu + tiền phòng (B4 trước VAT).
 * grossProfit = grossRevenue − lương GV lớp tự mở − tiền phòng lớp tự mở.
 * netProfit = grossProfit − chi phí chung (expenses tháng đó).
 */
export async function GET(req: Request) {
  const auth = await requireAuth("report");
  if (!auth.user) return auth.response!;
  const month = new URL(req.url).searchParams.get("month") ?? (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  })();
  if (!/^\d{4}-\d{2}$/.test(month)) return fail("Tháng không hợp lệ", 400);

  const classes = await prisma.class.findMany({
    include: {
      slots: true,
      teachers: { include: { staff: true } },
      enrollments: { include: { class: { include: { slots: true } } } },
    },
  });
  const acceptance = await computeAcceptance(month);
  const expenses = await prisma.expense.findMany({ where: { month }, orderBy: { id: "asc" } });

  let selfTuition = 0;
  let linkedTuition = 0;
  let mgmtFeeTotal = 0;
  const byTeacherMap = new Map<string, { staffName: string; tuition: number; mgmtFee: number; salary: number }>();
  const byClass: { classId: number; className: string; type: string; tuitionDue: number; sessions: number }[] = [];

  for (const cls of classes) {
    let classTuition = 0;
    let classSessions = 0;
    for (const enr of cls.enrollments) {
      const ledger = await buildLedger(enr as never, [month]);
      const ml = ledger.months[0];
      classTuition += ml?.due ?? 0;
      classSessions += ml?.sessions ?? 0;
    }
    byClass.push({ classId: cls.id, className: cls.name, type: cls.type, tuitionDue: classTuition, sessions: classSessions });
    if (cls.type === "Tự mở") {
      selfTuition += classTuition;
    } else {
      linkedTuition += classTuition;
      const mainTeacher = cls.teachers.find((t) => t.role === "GV chính");
      const pct = mainTeacher?.staff.mgmtFeePercent ?? (await getSettingNum("mgmtFeeDefault"));
      mgmtFeeTotal += Math.round((classTuition * pct) / 100);
      if (mainTeacher) {
        const cur = byTeacherMap.get(mainTeacher.staff.name) ?? { staffName: mainTeacher.staff.name, tuition: 0, mgmtFee: 0, salary: 0 };
        cur.tuition += classTuition;
        cur.mgmtFee += Math.round((classTuition * pct) / 100);
        byTeacherMap.set(mainTeacher.staff.name, cur);
      }
    }
  }

  // Lương + tiền phòng lớp tự mở (từ đối soát từng GV tự mở).
  let selfTeacherCost = 0;
  let selfRoomCost = 0;
  const selfOpenedTeachers = new Set<number>();
  for (const cls of classes) {
    if (cls.type !== "Tự mở") continue;
    for (const t of cls.teachers) selfOpenedTeachers.add(t.staffId);
  }
  // Tiền phòng lớp tự mở: lấy từ B2 (theo lớp).
  const selfClassIds = new Set(classes.filter((c) => c.type === "Tự mở").map((c) => c.id));
  for (const row of acceptance.b2.byClass) {
    if (selfClassIds.has(row.classId)) selfRoomCost += row.amount;
  }
  for (const staffId of selfOpenedTeachers) {
    const st = await computeSettlement(staffId, month);
    for (const r of st.rows) {
      if (r.type === "Tự mở") selfTeacherCost += r.teacherSalary;
    }
  }

  const roomTotal = acceptance.b4.totalBeforeVat;
  const grossRevenue = mgmtFeeTotal + selfTuition + roomTotal;
  const grossProfit = grossRevenue - selfTeacherCost - selfRoomCost;
  const commonCosts = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = grossProfit - commonCosts;

  const byTeacher = [...byTeacherMap.values()];

  return ok({
    month,
    basis: "Học phí phải thu",
    grossRevenue,
    grossProfit,
    commonCosts,
    netProfit,
    selfOpened: { tuition: selfTuition, teacherCost: selfTeacherCost, roomCost: selfRoomCost },
    linked: { tuition: linkedTuition, mgmtFee: mgmtFeeTotal },
    byTeacher,
    byClass,
    expenses: expenses.map((e) => ({ id: e.id, name: e.name, amount: e.amount, note: e.note ?? "" })),
  });
}
