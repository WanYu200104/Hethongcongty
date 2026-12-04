import { prisma } from "./prisma";
import { addMonths, fmtDate, monthOf, monthRange, parseDate } from "./auth";
import { getSettingNum } from "./settings";

export type SlotLike = {
  id: number;
  weekday: number;
  startTime: string;
  endTime: string;
  roomId: number;
  // Giá phòng riêng của slot; null/undefined = dùng room.defaultPrice.
  price?: number | null;
};

export type SessionOccurrence = {
  date: string;
  weekday: number;
  startTime: string;
  endTime: string;
  roomId: number | null;
  roomName: string;
  roomLabel: string;
  price: number;
  isCancelled: boolean;
  isHoliday: boolean;
  isOnline: boolean;
  classSessionId: number;
  overrideKinds: string[];
  teacherId: number | null;
  officeCovered?: boolean;
};

export type ClassLike = {
  id: number;
  slots: SlotLike[];
};

type OverrideRow = {
  classSessionId: number | null;
  date: Date;
  kind: string;
  roomId: number | null;
  teacherId: number | null;
};

function daysInRange(from: string, to: string): string[] {
  const out: string[] = [];
  const cur = parseDate(from)!;
  const end = parseDate(to)!;
  while (cur <= end) {
    out.push(fmtDate(cur)!);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/**
 * Chạy các tác vụ bất đồng bộ với giới hạn đồng thời (bounded concurrency).
 * Dùng cho các vòng lặp buildLedger theo từng ghi danh: mỗi buildLedger độc
 * lập (chỉ đọc dữ liệu của 1 ghi danh) nên chạy song song được, nhưng phải
 * giới hạn để không làm nghẽn connection pool của Postgres/Neon.
 * Kết quả giữ đúng thứ tự đầu vào; business logic không đổi.
 */
export const LEDGER_CONCURRENCY = 8;

export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/**
 * Cache theo request cho các tra cứu chỉ-đọc mà buildLedger lặp lại ở mọi
 * ghi danh của cùng một lớp: generateSessions chỉ là hàm thuần của
 * (slot của lớp, tháng, khoảng ngày) + trạng thái DB tại thời điểm request,
 * và priceForMonth chỉ phụ thuộc (lớp, tháng). Memoize trong 1 request trả
 * về kết quả Y HỆT như tính lại — chỉ tránh truy vấn trùng lặp.
 * Mỗi request tạo 1 context riêng (createLedgerContext) và truyền xuống;
 * không truyền context thì hành vi cũ giữ nguyên (không cache).
 */
export type LedgerContext = {
  sessions: Map<string, Promise<SessionOccurrence[]>>;
  prices: Map<string, Promise<number>>;
};

export function createLedgerContext(): LedgerContext {
  return { sessions: new Map(), prices: new Map() };
}

/**
 * Sinh các buổi học của lớp trong khoảng ngày.
 * - Buổi theo slot weekday; lễ toàn trung tâm / lễ riêng lớp => isHoliday (không tính tiền).
 * - Override cancel => isCancelled; online => isOnline (tính tiền, không tính phòng);
 *   room_change => đổi roomId/giá buổi đó; substitute => teacherId dạy thay;
 *   extra/makeup => thêm buổi ngoài lịch slot (ngày override).
 * Override mồ côi (classSessionId không thuộc lớp) bị bỏ qua ở đây, liệt kê ở acceptance.
 */
export async function generateSessions(
  cls: ClassLike,
  month: string,
  range?: { from: string; to: string },
  ctx?: LedgerContext
): Promise<SessionOccurrence[]> {
  const { from, to } = range ?? monthRange(month);
  if (!ctx) return generateSessionsFresh(cls, from, to);
  const slotKey = cls.slots
    .map((s) => [s.id, s.weekday, s.startTime, s.endTime, s.roomId, s.price ?? ""].join(":"))
    .join("|");
  const key = `${cls.id}|${slotKey}|${month}|${from}|${to}`;
  const cached = ctx.sessions.get(key);
  if (cached) return cached;
  const p = generateSessionsFresh(cls, from, to);
  ctx.sessions.set(key, p);
  p.catch(() => {
    if (ctx.sessions.get(key) === p) ctx.sessions.delete(key);
  });
  return p;
}

async function generateSessionsFresh(
  cls: ClassLike,
  from: string,
  to: string
): Promise<SessionOccurrence[]> {
  const slotIds = cls.slots.map((s) => s.id);
  const rooms = (await prisma.room.findMany()) as { id: number; name: string; gridLabel: string; defaultPrice: number }[];
  const [holidays, overrides] = await Promise.all([
    prisma.holiday.findMany({
      where: {
        date: { gte: parseDate(from)!, lte: parseDate(to)! },
        OR: [{ classId: null }, { classId: cls.id }],
      },
    }),
    slotIds.length
      ? prisma.sessionOverride.findMany({
          where: {
            classSessionId: { in: slotIds },
            date: { gte: parseDate(from)!, lte: parseDate(to)! },
          },
        })
      : Promise.resolve([] as OverrideRow[]),
  ]);
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const holidayDates = new Set((holidays as { date: Date }[]).map((h) => fmtDate(h.date)));
  const overridesByKey = new Map<string, OverrideRow[]>();
  for (const o of overrides) {
    const key = `${o.classSessionId}|${fmtDate(o.date)}`;
    const arr = overridesByKey.get(key) ?? [];
    arr.push(o);
    overridesByKey.set(key, arr);
  }

  const sessions: SessionOccurrence[] = [];
  for (const dateStr of daysInRange(from, to)) {
    const d = parseDate(dateStr)!;
    const weekday = d.getUTCDay();
    for (const slot of cls.slots) {
      if (slot.weekday !== weekday) continue;
      const key = `${slot.id}|${dateStr}`;
      const ovs = overridesByKey.get(key) ?? [];
      const kinds = ovs.map((o) => o.kind);
      const isHoliday = holidayDates.has(dateStr);
      const isCancelled = kinds.includes("cancel") || isHoliday;
      const isOnline = kinds.includes("online");
      const roomChange = ovs.find((o) => o.kind === "room_change" && o.roomId != null);
      const sub = ovs.find((o) => o.kind === "substitute" && o.teacherId != null);
      const roomId = roomChange?.roomId ?? slot.roomId;
      const room = roomById.get(roomId);
      // Giá phòng buổi này: đổi phòng => giá mặc định của phòng mới;
      // không đổi => giá riêng của slot (nếu có), else giá mặc định của phòng.
      const price = roomChange ? room?.defaultPrice ?? 0 : slot.price ?? room?.defaultPrice ?? 0;
      sessions.push({
        date: dateStr,
        weekday,
        startTime: slot.startTime,
        endTime: slot.endTime,
        roomId,
        roomName: room?.name ?? "",
        roomLabel: room?.gridLabel ?? "",
        price,
        isCancelled,
        isHoliday,
        isOnline,
        classSessionId: slot.id,
        overrideKinds: kinds,
        teacherId: sub?.teacherId ?? null,
      });
    }
  }
  // Buổi bù / thêm (extra, makeup) ngoài lịch slot.
  for (const o of overrides) {
    if (o.kind !== "extra" && o.kind !== "makeup") continue;
    const dateStr = fmtDate(o.date)!;
    if (sessions.some((s) => s.classSessionId === o.classSessionId && s.date === dateStr)) continue;
    const slot = cls.slots.find((s) => s.id === o.classSessionId);
    if (!slot) continue;
    const roomId = o.roomId ?? slot.roomId;
    const room = roomById.get(roomId);
    // Buổi bù/thêm: đổi phòng (roomId riêng) => giá mặc định phòng đó;
    // không đổi => giá riêng của slot, else giá mặc định của phòng.
    const price = o.roomId != null ? room?.defaultPrice ?? 0 : slot.price ?? room?.defaultPrice ?? 0;
    sessions.push({
      date: dateStr,
      weekday: parseDate(dateStr)!.getUTCDay(),
      startTime: slot.startTime,
      endTime: slot.endTime,
      roomId,
      roomName: room?.name ?? "",
      roomLabel: room?.gridLabel ?? "",
      price,
      isCancelled: false,
      isHoliday: holidayDates.has(dateStr),
      isOnline: false,
      classSessionId: slot.id,
      overrideKinds: [o.kind],
      teacherId: o.teacherId ?? null,
    });
  }
  sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.startTime.localeCompare(b.startTime)));
  return sessions;
}

/** Giá/buổi của lớp trong tháng: class_month_settings ưu tiên, else defaultTuitionPerSession. */
export async function priceForMonth(
  classId: number,
  month: string,
  defaultTuition: number,
  ctx?: LedgerContext
): Promise<number> {
  if (!ctx) {
    const row = await prisma.classMonthSetting.findUnique({
      where: { classId_month: { classId, month } },
    });
    return row ? row.pricePerSession : defaultTuition;
  }
  const key = `${classId}|${month}|${defaultTuition}`;
  const cached = ctx.prices.get(key);
  if (cached) return cached;
  const p = (async () => {
    const row = await prisma.classMonthSetting.findUnique({
      where: { classId_month: { classId, month } },
    });
    return row ? row.pricePerSession : defaultTuition;
  })();
  ctx.prices.set(key, p);
  p.catch(() => {
    if (ctx.prices.get(key) === p) ctx.prices.delete(key);
  });
  return p;
}

export type MonthLedger = {
  month: string;
  sessions: number;
  pricePerSession: number;
  due: number;
  discount: number;
  allocated: number;
  debt: number;
};

export type EnrollmentLedger = {
  enrollmentId: number;
  classId: number;
  className: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  months: MonthLedger[];
  totalDue: number;
  totalPaid: number;
  totalDebt: number;
  surplus: number;
};

type EnrollmentLike = {
  id: number;
  studentId: number;
  classId: number;
  startDate: Date | null;
  endDate: Date | null;
  status: string;
  class: { id: number; name: string; defaultTuitionPerSession: number; slots: SlotLike[] };
};

/**
 * Sổ học phí của một ghi danh qua các tháng cho trước (mặc định: từ tháng bắt đầu
 * tới tháng hiện tại + tháng sau, tối thiểu 1 tháng).
 * Quy tắc (contract):
 * - Thiếu startDate => 0 buổi ở mọi tháng (E3/H2).
 * - Bảo lưu không có ngày bảo lưu (endDate trống) => 0 buổi ở mọi tháng (E1).
 * - Đã nghỉ / Chuyển lớp / Bảo lưu có ngày => chỉ tính buổi <= endDate.
 * - Buổi trung tâm hủy (lễ/hủy) không tính tiền; HS nghỉ phép/không phép vẫn tính.
 * - FIFO: tiền ròng (đóng + chuyển đến − chuyển đi − hoàn) phân bổ tháng nợ cũ nhất trước.
 * - FIX FIFO 1 tháng (2026-12-04): khi chỉ yêu cầu một số tháng (vd [tháng 12]),
 *   phân bổ phải trừ tiền các tháng trước đã tiêu thụ. Hệ gốc (server logic.ts
 *   buildLedger) luôn tính từ startMonth tới throughMonth rồi FIFO trên toàn bộ
 *   đó; ở đây cũng vậy — tính toàn bộ từ tháng bắt đầu ghi danh tới tháng yêu
 *   cầu lớn nhất, chạy FIFO trên toàn bộ, rồi chỉ trả về các tháng được yêu cầu
 *   (đúng thứ tự yêu cầu). Tổng (totalDue/totalDebt/surplus) tính trên toàn bộ
 *   khoảng tính để nhất quán (không caller nào đọc tổng khi gọi 1 tháng — chỉ
 *   trang hồ sơ học sinh đọc tổng và nó gọi không truyền months nên không đổi).
 */
export async function buildLedger(
  enrollment: EnrollmentLike,
  months?: string[],
  ctx?: LedgerContext
): Promise<EnrollmentLedger> {
  const startDateStr = fmtDate(enrollment.startDate);
  const endDateStr = fmtDate(enrollment.endDate);
  const now = new Date();
  const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  let monthArr = months;
  if (!monthArr) {
    const fromMonth = startDateStr ? monthOf(startDateStr) : currentMonth;
    // Tính từ tháng bắt đầu tới tháng hiện tại; nếu startDate ở tương lai thì chỉ tháng đó.
    const endMonth = fromMonth > currentMonth ? fromMonth : currentMonth;
    monthArr = [];
    let cur = fromMonth;
    while (cur <= endMonth) {
      monthArr.push(cur);
      cur = addMonths(cur, 1);
    }
  }

  // Khoảng tính đầy đủ cho FIFO: từ tháng bắt đầu ghi danh (hoặc tháng yêu cầu
  // sớm nhất nếu thiếu startDate) tới tháng yêu cầu lớn nhất. Khi months không
  // truyền vào thì khoảng này trùng đúng monthArr nên hành vi không đổi. Khi
  // ghi danh bắt đầu sau mọi tháng yêu cầu thì khoảng tính = các tháng yêu cầu
  // (đều 0 buổi do lọc theo startDate).
  const requestedMonths = monthArr;
  let computeMonths = monthArr;
  if (requestedMonths.length > 0) {
    const minReq = requestedMonths.reduce((a, b) => (a < b ? a : b));
    const maxReq = requestedMonths.reduce((a, b) => (a > b ? a : b));
    const fromMonth = startDateStr ? monthOf(startDateStr) : minReq;
    const computeStart = fromMonth < minReq ? fromMonth : minReq;
    if (computeStart < minReq) {
      computeMonths = [];
      let cur = computeStart;
      while (cur <= maxReq) {
        computeMonths.push(cur);
        cur = addMonths(cur, 1);
      }
    }
  }

  const [payments, refunds, discounts, transfersOut, transfersIn] = await Promise.all([
    prisma.payment.findMany({ where: { enrollmentId: enrollment.id } }),
    prisma.refund.findMany({ where: { enrollmentId: enrollment.id } }),
    prisma.discount.findMany({ where: { enrollmentId: enrollment.id } }),
    prisma.tuitionTransfer.findMany({ where: { sourceEnrollmentId: enrollment.id } }),
    prisma.tuitionTransfer.findMany({ where: { targetEnrollmentId: enrollment.id } }),
  ]);

  const totalPaidRaw =
    payments.reduce((s, p) => s + p.amount, 0) +
    transfersIn.reduce((s, t) => s + t.amount, 0) -
    transfersOut.reduce((s, t) => s + t.amount, 0) -
    refunds.reduce((s, r) => s + r.amount, 0);

  // Ngày dừng tính tiền: Bảo lưu/Đã nghỉ/Chuyển lớp dừng ở endDate; Bảo lưu không có
  // ngày thì dừng hẳn (0 buổi mọi tháng).
  const stopAll = enrollment.status === "Bảo lưu" && !endDateStr;
  const effectiveEnd = stopAll ? null : endDateStr;

  // Tính trên toàn bộ khoảng tính (computeMonths) để FIFO trừ đúng tiền các
  // tháng trước; tháng nào cũng chỉ đọc dữ liệu của ghi danh này. Các tháng
  // độc lập (giá + buổi + giảm giá chỉ phụ thuộc tháng đó) nên tính song song
  // có giới hạn (mapLimit); thứ tự kết quả giữ đúng computeMonths, và FIFO
  // chạy sau trên toàn bộ monthLedgers nên kết quả phân bổ không đổi.
  const monthLedgers: MonthLedger[] = await mapLimit(computeMonths, LEDGER_CONCURRENCY, async (month) => {
    const price = await priceForMonth(enrollment.classId, month, enrollment.class.defaultTuitionPerSession, ctx);
    let sessions = 0;
    if (startDateStr && !stopAll) {
      const all = await generateSessions(enrollment.class, month, undefined, ctx);
      sessions = all.filter((s) => {
        if (s.isCancelled) return false;
        if (s.date < startDateStr) return false;
        if (effectiveEnd && s.date > effectiveEnd) return false;
        return true;
      }).length;
    }
    const gross = sessions * price;
    let discount = 0;
    for (const d of discounts) {
      if (month < d.startMonth) continue;
      if (d.endMonth && month > d.endMonth) continue;
      if (d.kind === "percent") discount += Math.round((gross * d.value) / 100);
      else discount += d.value;
    }
    discount = Math.min(discount, gross);
    return {
      month,
      sessions,
      pricePerSession: price,
      due: gross - discount,
      discount,
      allocated: 0,
      debt: gross - discount,
    };
  });

  // FIFO theo tháng nợ cũ nhất, trên toàn bộ khoảng tính.
  let remaining = totalPaidRaw;
  for (const ml of monthLedgers) {
    if (remaining <= 0) break;
    const alloc = Math.min(remaining, ml.due);
    ml.allocated = alloc;
    ml.debt = ml.due - alloc;
    remaining -= alloc;
  }
  // Tổng tính trên toàn bộ khoảng tính (nhất quán: totalPaid − totalDue).
  const totalDue = monthLedgers.reduce((s, m) => s + m.due, 0);
  const totalAllocated = monthLedgers.reduce((s, m) => s + m.allocated, 0);
  const totalDebt = monthLedgers.reduce((s, m) => s + m.debt, 0);
  const surplus = Math.max(0, totalPaidRaw - totalDue);
  // Chỉ trả về các tháng được yêu cầu, đúng thứ tự yêu cầu.
  const byMonth = new Map(monthLedgers.map((m) => [m.month, m]));
  const returnedMonths = requestedMonths.map((m) => byMonth.get(m)!).filter(Boolean);

  return {
    enrollmentId: enrollment.id,
    classId: enrollment.classId,
    className: enrollment.class.name,
    status: enrollment.status,
    startDate: startDateStr,
    endDate: endDateStr,
    months: returnedMonths,
    totalDue,
    totalPaid: totalPaidRaw,
    totalDebt,
    surplus,
  };
}

/** Ghi danh đã tham gia chuyển học phí (đi hoặc đến) => khóa chuyển/bảo lưu/hoàn. */
export async function hasTransfer(enrollmentId: number): Promise<boolean> {
  const n = await prisma.tuitionTransfer.count({
    where: { OR: [{ sourceEnrollmentId: enrollmentId }, { targetEnrollmentId: enrollmentId }] },
  });
  return n > 0;
}

/** Số buổi ĐÃ DIỄN RA tới hôm nay trong tháng (cho suggest hoàn phí — không đếm buổi tương lai). */
export async function sessionsHeldToToday(
  enrollment: EnrollmentLike,
  month: string
): Promise<number> {
  const today = fmtDate(new Date())!;
  const startDateStr = fmtDate(enrollment.startDate);
  if (!startDateStr) return 0;
  const all = await generateSessions(enrollment.class, month);
  return all.filter((s) => !s.isCancelled && s.date <= today && s.date >= startDateStr).length;
}

/** Công thức gợi ý hoàn phí dùng chung cho GET suggest và POST. */
export async function suggestRefund(enrollmentId: number, month: string, sessionsUsed?: number) {
  const enr = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { class: { include: { slots: true } } },
  });
  if (!enr) return null;
  const ledger = await buildLedger(enr as never, [month]);
  const ml = ledger.months[0];
  const monthDue = ml?.due ?? 0;
  const monthAllocated = ml?.allocated ?? 0;
  const price = ml?.pricePerSession ?? enr.class.defaultTuitionPerSession;
  // D4: sessionsUsed mặc định = số buổi ĐÃ DIỄN RA tới hôm nay (không đếm buổi tương lai).
  const used = sessionsUsed ?? (await sessionsHeldToToday(enr as never, month));
  const [t1, t2, pBefore, p12, p3] = await Promise.all([
    getSettingNum("refundThreshold1"),
    getSettingNum("refundThreshold2"),
    getSettingNum("refundBeforeFirst"),
    getSettingNum("refundAfter12"),
    getSettingNum("refundAfter3Plus"),
  ]);
  let percent: number;
  let reason: string;
  if (monthAllocated <= 0) {
    percent = 0;
    reason = "Tháng này chưa có tiền đóng để hoàn.";
  } else if (used <= t1) {
    percent = pBefore;
    reason = `Hoàn trước buổi đầu tiên của tháng: hoàn ${pBefore}% học phí đã đóng của tháng.`;
  } else if (used <= t2) {
    percent = p12;
    reason = `Đã học ${used} buổi: hoàn ${p12}% phần học phí còn lại của tháng.`;
  } else {
    percent = p3;
    reason =
      p3 > 0
        ? `Đã học từ ${t2 + 1} buổi trở lên: hoàn ${p3}% phần học phí còn lại của tháng.`
        : `Đã học từ ${t2 + 1} buổi trở lên: không hoàn học phí tháng này.`;
  }
  // Công thức: trước buổi đầu 100% tiền đã đóng; 1–2 buổi: % × (đã đóng − buổi đã dùng × giá);
  // ≥3 buổi: % (setting) × phần còn lại.
  let amount = 0;
  if (monthAllocated > 0) {
    if (used <= t1) amount = Math.round((monthAllocated * percent) / 100);
    else amount = Math.round((Math.max(0, monthAllocated - used * price) * percent) / 100);
  }
  return { amount, percent, monthAllocated, monthDue, sessionsUsed: used, reason };
}
