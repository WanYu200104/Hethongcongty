import { prisma } from "./prisma";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY, type LedgerContext } from "./ledger";
import { getSettingNum } from "./settings";
import { addMonths, fmtDate, monthOf } from "./auth";
import {
  heldSessions,
  isSettlementOwner,
  teacherSalaryFor,
  tasOf,
  SEEDED_CLASS_START_DATES,
  type ClassTeacherLite,
} from "./classSessions";

/**
 * Đối soát tháng của một giáo viên — đúng hệ gốc
 * (getteachersettlement trong server/src/actions.ts).
 *
 * - Lớp liên kết do giáo viên phụ trách buổi cố định (slot teacher) làm chủ:
 *   học phí tính bằng sổ học phí (buildLedger, như trang lớp và báo cáo
 *   tháng), trừ phí quản lý (theo % của chính giáo viên, trên phần học phí
 *   theo tỉ lệ buổi dạy), tiền phòng (gồm VAT vatTeacher), lương GV/TA.
 * - Giáo viên lớp tự mở và giáo viên thứ hai (GV phụ / GV chính thứ hai)
 *   không thu học phí: chỉ hiện dòng lương (số buổi × lương/buổi), số tiền
 *   âm (trung tâm trả lương).
 * - Trợ giảng không có đối soát (không nằm trong teacherClassIds của hệ gốc).
 * - previousBalance = tổng cần đóng các tháng trước (từ tháng dữ liệu sớm
 *   nhất) trừ các khoản nộp/hoàn trước tháng này; finalDue = previousBalance
 *   + cần đóng tháng này − đã nộp/hoàn trong tháng. Không áp dụng tạm ứng.
 *
 * Khác hệ gốc duy nhất: học phí tháng dùng sổ học phí mới (ledger.ts — giữ
 * nguyên theo yêu cầu; sổ này tính 0 buổi cho ghi danh Bảo lưu chưa có ngày
 * bảo lưu, trong khi hệ gốc vẫn tính — vd Trịnh Quỳnh Chi / Toán 12, nên phí
 * quản lý của Trung ở Toán 12 thấp hơn hệ gốc 120.000đ (T10/T12) và 150.000đ
 * (T11)). Số dư lũy kế cũng vì vậy thấp hơn hệ gốc đúng các khoản đó.
 */

export type SettlementRow = {
  classId: number;
  className: string;
  /** Loại hình hệ gốc: "tu_mo" | "lien_ket". */
  classType: string;
  salaryOnly: boolean;
  sessionsTotal: number;
  sessionsByTeacher: number;
  tuitionGross: number;
  mgmtFee: number;
  roomCost: number;
  teacherSalary: number;
  taSalary: number;
  amountDue: number;
  /** Bí danh tương thích trang hồ sơ nhân sự (dùng chung API này):
   *  type = "Tự mở" | "Liên kết", sessions = buổi của giáo viên. */
  type: string;
  sessions: number;
};

export type SettlementResult = {
  staffId: number;
  teacherName: string;
  /** Bí danh tương thích trang hồ sơ nhân sự. */
  staffName: string;
  month: string;
  mgmtFeePercent: number | null;
  rows: SettlementRow[];
  totals: {
    tuitionGross: number;
    mgmtFee: number;
    roomCost: number;
    teacherSalary: number;
    taSalary: number;
    amountDue: number;
  };
  previousBalance: number;
  transferredThisMonth: number;
  finalDue: number;
  transfers: { id: number; date: string; amount: number; note: string }[];
};

type StaffLite = { id: number; name: string; mgmtFeePercent: number | null; salaryPerSession: number };

type ClassFull = {
  id: number;
  name: string;
  type: string;
  startDate: Date | null;
  endDate: Date | null;
  slots: { id: number; weekday: number; startTime: string; endTime: string; roomId: number; price: number | null; teacherId: number | null }[];
  teachers: (ClassTeacherLite & { staff: StaffLite })[];
  enrollments: {
    id: number;
    studentId: number;
    classId: number;
    startDate: Date | null;
    endDate: Date | null;
    status: string;
    class: { id: number; name: string; defaultTuitionPerSession: number; slots: { id: number; weekday: number; startTime: string; endTime: string; roomId: number; price: number | null }[] };
  }[];
};

function sumRows(rows: SettlementRow[]) {
  return {
    tuitionGross: rows.reduce((s, r) => s + r.tuitionGross, 0),
    mgmtFee: rows.reduce((s, r) => s + r.mgmtFee, 0),
    roomCost: rows.reduce((s, r) => s + r.roomCost, 0),
    teacherSalary: rows.reduce((s, r) => s + r.teacherSalary, 0),
    taSalary: rows.reduce((s, r) => s + r.taSalary, 0),
    amountDue: rows.reduce((s, r) => s + r.amountDue, 0),
  };
}

async function computeMonthRows(
  staff: StaffLite,
  vatTeacher: number,
  classes: ClassFull[],
  month: string,
  ctx: LedgerContext,
): Promise<SettlementRow[]> {
  const staffId = staff.id;
  const feePercent = staff.mgmtFeePercent ?? 0;
  // Lớp nhân sự này dạy (vai trò khác Trợ giảng), cả liên kết lẫn tự mở.
  const myClasses = classes.filter((cls) =>
    cls.teachers.some((t) => t.staffId === staffId && t.role !== "Trợ giảng"),
  );
  const rows = await mapLimit(myClasses, LEDGER_CONCURRENCY, async (cls) => {
    const teachers: ClassTeacherLite[] = cls.teachers.map((t) => ({
      id: t.id,
      staffId: t.staffId,
      role: t.role,
      salaryPerSession: t.salaryPerSession,
    }));
    const sessions = await heldSessions(cls, teachers, month, ctx);
    if (sessions.length === 0) return null;
    const classType = cls.type === "Tự mở" ? "tu_mo" : "lien_ket";
    const typeLabel = cls.type === "Tự mở" ? "Tự mở" : "Liên kết";
    const owner = isSettlementOwner(cls.type, cls.slots, teachers, staffId);
    if (!owner) {
      // Dòng lương thuần: mọi buổi của lớp theo mức lương/buổi của mình.
      const teacherSalary = sessions.length * teacherSalaryFor(teachers, staff, staffId);
      return {
        classId: cls.id,
        className: cls.name,
        classType,
        salaryOnly: true,
        sessionsTotal: sessions.length,
        sessionsByTeacher: sessions.length,
        tuitionGross: 0,
        mgmtFee: 0,
        roomCost: 0,
        teacherSalary,
        taSalary: 0,
        amountDue: -teacherSalary,
        type: typeLabel,
        sessions: sessions.length,
      } satisfies SettlementRow;
    }
    const byTeacher = sessions.filter((s) => s.teacherId === staffId);
    // Học phí của lớp lấy từ SỔ HỌC PHÍ (buildLedger) — cùng một phép tính
    // với trang lớp, hồ sơ học sinh và báo cáo tháng.
    const ledgers = await mapLimit(cls.enrollments, LEDGER_CONCURRENCY, (enr) =>
      buildLedger(enr as never, [month], ctx),
    );
    let classGross = 0;
    for (const ledger of ledgers) classGross += ledger.months[0]?.due ?? 0;
    const share = sessions.length > 0 ? byTeacher.length / sessions.length : 0;
    const tuitionGross = Math.round(classGross * share);
    const mgmtFee = Math.round((tuitionGross * feePercent) / 100);
    const roomCost = Math.round(
      byTeacher.filter((s) => !s.isOnline).reduce((sum, s) => sum + s.price, 0) *
        (1 + vatTeacher / 100),
    );
    const teacherSalary = byTeacher.length * teacherSalaryFor(teachers, staff, staffId);
    const taSalary = Math.round(
      byTeacher.length * tasOf(teachers).reduce((sum, t) => sum + t.salaryPerSession, 0),
    );
    const amountDue = tuitionGross - mgmtFee - roomCost - teacherSalary - taSalary;
    return {
      classId: cls.id,
      className: cls.name,
      classType,
      salaryOnly: false,
      sessionsTotal: sessions.length,
      sessionsByTeacher: byTeacher.length,
      tuitionGross,
      mgmtFee,
      roomCost,
      teacherSalary,
      taSalary,
      amountDue,
      type: typeLabel,
      sessions: byTeacher.length,
    } satisfies SettlementRow;
  });
  return rows.filter((r): r is SettlementRow => r !== null);
}

/**
 * Tháng bắt đầu của sổ học phí, suy ra từ dữ liệu (hệ gốc earliestDataMonth):
 * tháng sớm nhất trong các mốc ngày bắt đầu lớp, ngày bắt đầu ghi danh, ngày
 * đóng tiền, ngày hoàn phí và ngày nộp/hoàn đối soát. Khi chưa có dữ liệu gì,
 * dùng tháng hiện tại.
 */
async function earliestDataMonth(): Promise<string> {
  const now = new Date();
  const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const [enr, pay, ref, ttr, tutr] = await Promise.all([
    prisma.enrollment.findFirst({ where: { startDate: { not: null } }, orderBy: { startDate: "asc" }, select: { startDate: true } }),
    prisma.payment.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    prisma.refund.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    prisma.teacherTransfer.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    prisma.tuitionTransfer.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
  ]);
  let min = "";
  const consider = (d: Date | null | undefined) => {
    const m = d ? monthOf(fmtDate(d) ?? "") : "";
    if (m && (!min || m < min)) min = m;
  };
  for (const sd of Object.values(SEEDED_CLASS_START_DATES)) {
    const m = monthOf(sd);
    if (!min || m < min) min = m;
  }
  consider(enr?.startDate);
  consider(pay?.date);
  consider(ref?.date);
  consider(ttr?.date);
  consider(tutr?.date);
  return min || current;
}

export async function computeSettlement(
  staffId: number,
  month: string,
  ctx?: LedgerContext,
): Promise<SettlementResult> {
  const ledgerCtx = ctx ?? createLedgerContext();
  const [staff, vatTeacher, myClasses, transfers] = await Promise.all([
    prisma.staff.findUnique({ where: { id: staffId } }),
    getSettingNum("vatTeacher"),
    prisma.classTeacher.findMany({
      where: { staffId },
      include: {
        class: {
          include: {
            slots: true,
            teachers: { include: { staff: true } },
            enrollments: { include: { class: { include: { slots: true } } } },
          },
        },
      },
    }),
    prisma.teacherTransfer.findMany({ where: { staffId }, orderBy: { date: "asc" } }),
  ]);
  if (!staff) {
    return {
      staffId,
      teacherName: "",
      staffName: "",
      month,
      mgmtFeePercent: null,
      rows: [],
      totals: { tuitionGross: 0, mgmtFee: 0, roomCost: 0, teacherSalary: 0, taSalary: 0, amountDue: 0 },
      previousBalance: 0,
      transferredThisMonth: 0,
      finalDue: 0,
      transfers: [],
    };
  }
  // Các lớp nhân sự này dạy (vai trò khác Trợ giảng) — lấy từ classTeachers
  // để khớp hệ gốc; mỗi lớp chỉ tính một lần.
  const classes: ClassFull[] = myClasses.map((ct) => ct.class as unknown as ClassFull);
  const staffLite: StaffLite = {
    id: staff.id,
    name: staff.name,
    mgmtFeePercent: staff.mgmtFeePercent,
    salaryPerSession: staff.salaryPerSession,
  };
  const rows = await computeMonthRows(staffLite, vatTeacher, classes, month, ledgerCtx);
  const totals = sumRows(rows);

  // previousBalance: tổng cần đóng các tháng trước trừ các khoản nộp/hoàn trước tháng này.
  let previousBalance = 0;
  const earliest = await earliestDataMonth();
  if (month > earliest) {
    const prevMonths: string[] = [];
    let cur = earliest;
    while (cur < month) {
      prevMonths.push(cur);
      cur = addMonths(cur, 1);
    }
    const prevRows = await mapLimit(prevMonths, LEDGER_CONCURRENCY, (m) =>
      computeMonthRows(staffLite, vatTeacher, classes, m, ledgerCtx),
    );
    previousBalance = prevRows.reduce((s, r) => s + sumRows(r).amountDue, 0);
  }
  previousBalance -= transfers
    .filter((t) => monthOf(fmtDate(t.date) ?? "") < month)
    .reduce((s, t) => s + t.amount, 0);
  const transferredThisMonth = transfers
    .filter((t) => monthOf(fmtDate(t.date) ?? "") === month)
    .reduce((s, t) => s + t.amount, 0);

  return {
    staffId,
    teacherName: staff.name,
    staffName: staff.name,
    month,
    mgmtFeePercent: staff.mgmtFeePercent,
    rows,
    totals,
    previousBalance,
    transferredThisMonth,
    finalDue: previousBalance + totals.amountDue - transferredThisMonth,
    transfers: transfers.map((t) => ({
      id: t.id,
      date: fmtDate(t.date) ?? "",
      amount: t.amount,
      note: t.note ?? "",
    })),
  };
}
