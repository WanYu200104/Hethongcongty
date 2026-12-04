import { prisma } from "./prisma";
import { buildLedger, createLedgerContext, mapLimit, LEDGER_CONCURRENCY, LedgerContext } from "./ledger";
import { generateSessions } from "./ledger";
import { getSettingNum } from "./settings";
import { addMonths } from "./auth";

export type SettlementRow = {
  classId: number;
  className: string;
  type: string;
  sessions: number;
  tuitionGross: number;
  mgmtFee: number;
  roomCost: number;
  teacherSalary: number;
  taSalary: number;
  amountDue: number;
};

export type SettlementResult = {
  staffId: number;
  staffName: string;
  month: string;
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
  finalDue: number;
};

type SharedMonthInputs = {
  staff: { id: number; name: string; mgmtFeePercent: number | null } | null;
  vatTeacher: number;
  mgmtDefault: number;
};

async function computeMonthRows(
  staffId: number,
  month: string,
  ctx: LedgerContext,
  shared?: SharedMonthInputs
): Promise<SettlementRow[]> {
  const [{ staff, vatTeacher, mgmtDefault }, myClasses] = await Promise.all([
    shared
      ? Promise.resolve(shared)
      : (async (): Promise<SharedMonthInputs> => {
          const [s, v, m] = await Promise.all([
            prisma.staff.findUnique({ where: { id: staffId } }),
            getSettingNum("vatTeacher"),
            getSettingNum("mgmtFeeDefault"),
          ]);
          return { staff: s, vatTeacher: v, mgmtDefault: m };
        })(),
    prisma.classTeacher.findMany({
      where: { staffId },
      include: {
        class: {
          include: {
            slots: true,
            teachers: { include: { staff: true } },
            enrollments: {
              include: { class: { include: { slots: true } } },
            },
          },
        },
      },
    }),
  ]);
  if (!staff) return [];

  // Các lớp độc lập nên tính song song có giới hạn; mapLimit giữ đúng thứ tự
  // lớp nên rows trả về cùng thứ tự như trước; mọi con số giữ nguyên.
  const rows = await mapLimit(myClasses, LEDGER_CONCURRENCY, async (ct) => {
    const cls = ct.class;
    // Buổi đã diễn ra trong tháng (không hủy, không lễ) — dùng để tính lương + tiền phòng.
    const sessions = await generateSessions(cls, month, undefined, ctx);
    const held = sessions.filter((s) => !s.isCancelled);
    const sessionCount = held.length;

    // Học phí phải thu của lớp trong tháng (tổng due của mọi ghi danh, sau giảm giá).
    // Các ghi danh độc lập nên tính song song có giới hạn; cộng dồn số nguyên
    // nên thứ tự tính không ảnh hưởng kết quả.
    const ledgers = await mapLimit(cls.enrollments, LEDGER_CONCURRENCY, (enr) =>
      buildLedger(enr as never, [month], ctx)
    );
    let tuitionGross = 0;
    for (const ledger of ledgers) tuitionGross += ledger.months[0]?.due ?? 0;

    // Tiền phòng (đã gồm VAT vatTeacher): buổi offline, không hủy — tính đủ
    // đơn giá phòng cho mọi buổi, kể cả buổi Vp. Quy tắc Vp tính 0 chỉ áp
    // dụng trong B5 và nhãn lưới ở acceptance; B1–B4 và đối soát vẫn tính
    // đủ giá như hệ gốc (generateSessions không đặt officeCovered, nên
    // s.price ở đây luôn là giá phòng đầy đủ).
    let roomBeforeVat = 0;
    for (const s of held) {
      if (s.isOnline) continue;
      roomBeforeVat += s.price;
    }
    const roomCost = Math.round((roomBeforeVat * (100 + vatTeacher)) / 100);

    // Phí quản lý: lớp tự mở = 0; lớp liên kết theo % của GV chính (fallback: của
    // chính nhân sự này, rồi default).
    let mgmtFee = 0;
    if (cls.type !== "Tự mở") {
      const mainTeacher = cls.teachers.find((t) => t.role === "GV chính");
      const pct = mainTeacher?.staff.mgmtFeePercent ?? staff.mgmtFeePercent ?? mgmtDefault;
      mgmtFee = Math.round((tuitionGross * pct) / 100);
    }

    // Lương của chính nhân sự này ở lớp này (mọi vai trò dạy: GV chính, GV phụ,
    // Trợ giảng, lớp tự mở — lỗi H3).
    const teacherSalary = sessionCount * ct.salaryPerSession;

    // Lương trợ giảng của lớp (trừ chính mình nếu mình là trợ giảng ở lớp này,
    // tránh đếm trùng với teacherSalary).
    let taSalary = 0;
    for (const t of cls.teachers) {
      if (t.role !== "Trợ giảng") continue;
      if (t.staffId === staffId) continue;
      taSalary += sessionCount * t.salaryPerSession;
    }

    const amountDue = tuitionGross - mgmtFee - roomCost - teacherSalary - taSalary;
    return {
      classId: cls.id,
      className: cls.name,
      type: cls.type,
      sessions: sessionCount,
      tuitionGross,
      mgmtFee,
      roomCost,
      teacherSalary,
      taSalary,
      amountDue,
    };
  });
  return rows;
}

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

/**
 * Đối soát tháng của một nhân sự. previousBalance = finalDue tháng trước,
 * tính bằng cách cộng dồn từ tháng 2026-06 (tháng sớm nhất có dữ liệu).
 */
export async function computeSettlement(staffId: number, month: string, ctx?: LedgerContext): Promise<SettlementResult> {
  const ledgerCtx = ctx ?? createLedgerContext();
  // Nhân sự + settings chỉ lấy 1 lần cho mọi tháng (trước đây computeMonthRows
  // lấy lại ở mỗi tháng); giá trị dùng để tính không đổi.
  const [staff, vatTeacher, mgmtDefault] = await Promise.all([
    prisma.staff.findUnique({ where: { id: staffId } }),
    getSettingNum("vatTeacher"),
    getSettingNum("mgmtFeeDefault"),
  ]);
  const shared: SharedMonthInputs = { staff, vatTeacher, mgmtDefault };
  const rows = await computeMonthRows(staffId, month, ledgerCtx, shared);
  const totals = sumRows(rows);

  let previousBalance = 0;
  const startMonth = "2026-06";
  if (month > startMonth) {
    // Các tháng độc lập (chỉ cộng dồn số dư) nên tính song song có giới hạn;
    // cộng số nguyên nên thứ tự tính không ảnh hưởng kết quả.
    const prevMonths: string[] = [];
    let cur = startMonth;
    while (cur < month) {
      prevMonths.push(cur);
      cur = addMonths(cur, 1);
    }
    const prevRows = await mapLimit(prevMonths, LEDGER_CONCURRENCY, (m) => computeMonthRows(staffId, m, ledgerCtx, shared));
    previousBalance = prevRows.reduce((s, r) => s + sumRows(r).amountDue, 0);
  }
  return {
    staffId,
    staffName: staff?.name ?? "",
    month,
    rows,
    totals,
    previousBalance,
    finalDue: previousBalance + totals.amountDue,
  };
}
