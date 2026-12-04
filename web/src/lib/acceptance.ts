import { prisma } from "./prisma";
import { generateSessions, SessionOccurrence, createLedgerContext, mapLimit, LEDGER_CONCURRENCY } from "./ledger";
import { getSettingNum } from "./settings";
import { fmtDate, monthRange, parseDate, addMonths } from "./auth";

export type AcceptanceDaySession = SessionOccurrence & {
  classId: number;
  className: string;
  teacherName: string;
  officeCovered: boolean;
};

export type AcceptanceWeek = {
  label: string;
  days: { date: string; sessions: AcceptanceDaySession[] }[];
};

function prevMonth(month: string): string {
  return addMonths(month, -1);
}

function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const cur = parseDate(from)!;
  const end = parseDate(to)!;
  while (cur <= end) {
    out.push(fmtDate(cur)!);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

type RoomAgg = { roomLabel: string; count: number; amount: number };

function aggByRoom(sessions: AcceptanceDaySession[], opts?: { excludeOnline?: boolean; zeroOfficeCovered?: boolean }): RoomAgg[] {
  const map = new Map<string, RoomAgg>();
  for (const s of sessions) {
    if (s.isCancelled) continue;
    if (opts?.excludeOnline && s.isOnline) continue;
    const amount = s.isOnline || (opts?.zeroOfficeCovered && s.officeCovered) ? 0 : s.price;
    const key = s.roomLabel || s.roomName;
    const cur = map.get(key) ?? { roomLabel: key, count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += amount;
    map.set(key, cur);
  }
  return [...map.values()];
}

/**
 * Nghiệm thu phòng tháng `month`.
 * - B1/B2/B3/B4 theo tháng dương lịch; B4 VAT = vatB4.
 * - B5 theo chu kỳ 26 tháng trước → 25 tháng này, VAT = vatRoom; 2 mục
 *   "Tháng trước còn lại" + "Phát sinh trong tháng".
 * - Vp: mỗi ngày chọn 1 buổi P.20 — ưu tiên lớp tự mở, rồi lớp P.20 ít HS nhất
 *   (hòa: giờ sớm nhất). Buổi Vp chỉ tính 0đ tiền phòng trong B5 (và nhãn
 *   "Phòng 4 - VP" trên lưới); B1–B4 vẫn tính đủ đơn giá phòng như mọi buổi
 *   khác (quy tắc hệ gốc). Tiền văn phòng cố định officeRent/tháng dương lịch.
 *   Buổi Vp trong "Tháng trước còn lại" của B5 tính 0đ (đã tính trong tiền
 *   thuê văn phòng cố định của tháng trước — G2, giữ nguyên quy tắc, không
 *   thu thêm).
 * - Buổi hủy: hiện trong lưới, không tính tổng. Buổi online: tính ở B1, loại khỏi B4.
 */
export async function computeAcceptance(month: string) {
  const [y, m] = month.split("-").map(Number);
  const prev = prevMonth(month);
  const { from: first, to: last } = monthRange(month);
  const prevRange = monthRange(prev);
  const cycleFrom = `${prev}-26`;
  const cycleTo = `${month}-25`;

  const [classes, rooms, vatB4, vatRoom, officeRent] = await Promise.all([
    prisma.class.findMany({
      include: {
        slots: true,
        teachers: { include: { staff: true } },
        enrollments: true,
      },
    }),
    prisma.room.findMany(),
    getSettingNum("vatB4"),
    getSettingNum("vatRoom"),
    getSettingNum("officeRent"),
  ]);
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const staffById = new Map<number, string>();
  for (const c of classes) for (const t of c.teachers) staffById.set(t.staff.id, t.staff.name);
  const slotIds = new Set(classes.flatMap((c) => c.slots.map((s) => s.id)));

  // Tất cả buổi trong khoảng 26 tháng trước → cuối tháng này (phủ cả lưới + B5).
  // Các lớp độc lập nên sinh buổi song song có giới hạn, dùng chung
  // LedgerContext để khỏi truy vấn trùng buổi/giá của cùng một lớp; thứ tự
  // buổi trong allSessions sau đó được sắp lại theo ngày ở lưới/B1–B5 nên
  // kết quả không đổi.
  const ctx = createLedgerContext();
  const perClass = await mapLimit(classes, LEDGER_CONCURRENCY, async (cls) => {
    const mainTeacher = cls.teachers.find((t) => t.role === "GV chính");
    const generated = await generateSessions(cls, month, { from: cycleFrom, to: last }, ctx);
    return generated.map((s) => {
      const teacherName = s.teacherId ? staffById.get(s.teacherId) ?? "" : mainTeacher?.staff.name ?? "";
      return { ...s, classId: cls.id, className: cls.name, teacherName, officeCovered: false };
    });
  });
  const allSessions: AcceptanceDaySession[] = perClass.flat();

  // Số HS của lớp tại một ngày (cho quy tắc chọn Vp).
  const studentCountOn = (classId: number, date: string): number => {
    const cls = classById.get(classId);
    if (!cls) return 0;
    return cls.enrollments.filter((e) => {
      const sd = fmtDate(e.startDate);
      const ed = fmtDate(e.endDate);
      if (!sd || sd > date) return false;
      if (ed && ed < date) return false;
      return e.status === "Đang học";
    }).length;
  };

  // Chọn buổi Vp mỗi ngày: buổi P.20 (Phòng 4, gridLabel "P.20").
  const byDate = new Map<string, AcceptanceDaySession[]>();
  for (const s of allSessions) {
    if (s.isCancelled) continue;
    const arr = byDate.get(s.date) ?? [];
    arr.push(s);
    byDate.set(s.date, arr);
  }
  for (const [date, list] of byDate) {
    const p20 = list.filter((s) => s.roomLabel === "P.20" && !s.isOnline);
    if (!p20.length) continue;
    const selfOpened = p20.filter((s) => classById.get(s.classId)?.type === "Tự mở");
    let chosen: AcceptanceDaySession;
    if (selfOpened.length) {
      chosen = selfOpened.sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
    } else {
      chosen = p20
        .map((s) => ({ s, n: studentCountOn(s.classId, date) }))
        .sort((a, b) => a.n - b.n || a.s.startTime.localeCompare(b.s.startTime))[0].s;
    }
    chosen.officeCovered = true;
  }

  const inRange = (s: AcceptanceDaySession, from: string, to: string) => s.date >= from && s.date <= to;
  const held = (s: AcceptanceDaySession) => !s.isCancelled;

  // ---- Lưới tuần: 26 tháng trước → cuối tháng ----
  const weekChunks: { label: string; from: string; to: string }[] = [
    { label: `Tuần tháng trước chưa nghiệm thu (${cycleFrom.slice(8)}–${prevRange.to.slice(8)}/${prev.slice(5)})`, from: cycleFrom, to: prevRange.to },
  ];
  const lastDay = Number(last.slice(8));
  let start = 1;
  let wi = 1;
  while (start <= lastDay) {
    const end = Math.min(start + 6, lastDay);
    weekChunks.push({
      label: `Tuần ${wi} (${String(start).padStart(2, "0")}–${String(end).padStart(2, "0")}/${String(m).padStart(2, "0")})`,
      from: `${month}-${String(start).padStart(2, "0")}`,
      to: `${month}-${String(end).padStart(2, "0")}`,
    });
    start = end + 1;
    wi += 1;
  }
  const weeks: AcceptanceWeek[] = weekChunks.map((w) => ({
    label: w.label,
    days: daysBetween(w.from, w.to).map((date) => ({
      date,
      sessions: allSessions.filter((s) => s.date === date),
    })),
  }));

  // ---- B1: theo giáo viên (buổi online vẫn đếm buổi, 0đ tiền phòng) ----
  const calSessions = allSessions.filter((s) => inRange(s, first, last));
  const b1Map = new Map<string, { staffName: string; sessions: number; online: number; amount: number; byRoom: Map<string, RoomAgg> }>();
  for (const s of calSessions) {
    if (!held(s)) continue;
    const key = s.teacherName || "(chưa rõ)";
    const cur = b1Map.get(key) ?? { staffName: key, sessions: 0, online: 0, amount: 0, byRoom: new Map() };
    cur.sessions += 1;
    if (s.isOnline) cur.online += 1;
    const amount = s.isOnline ? 0 : s.price;
    cur.amount += amount;
    const rk = s.roomLabel || s.roomName;
    const ra = cur.byRoom.get(rk) ?? { roomLabel: rk, count: 0, amount: 0 };
    ra.count += 1;
    ra.amount += amount;
    cur.byRoom.set(rk, ra);
    b1Map.set(key, cur);
  }
  const b1ByTeacher = [...b1Map.values()].map((t) => ({ ...t, byRoom: [...t.byRoom.values()] }));
  const b1Totals = {
    sessions: b1ByTeacher.reduce((s, t) => s + t.sessions, 0),
    online: b1ByTeacher.reduce((s, t) => s + t.online, 0),
    amount: b1ByTeacher.reduce((s, t) => s + t.amount, 0),
  };

  // ---- B2: theo lớp ----
  const b2Map = new Map<number, { classId: number; className: string; sessions: number; online: number; amount: number; byRoom: Map<string, RoomAgg> }>();
  for (const s of calSessions) {
    if (!held(s)) continue;
    const cur = b2Map.get(s.classId) ?? { classId: s.classId, className: s.className, sessions: 0, online: 0, amount: 0, byRoom: new Map() };
    cur.sessions += 1;
    if (s.isOnline) cur.online += 1;
    const amount = s.isOnline ? 0 : s.price;
    cur.amount += amount;
    const rk = s.roomLabel || s.roomName;
    const ra = cur.byRoom.get(rk) ?? { roomLabel: rk, count: 0, amount: 0 };
    ra.count += 1;
    ra.amount += amount;
    cur.byRoom.set(rk, ra);
    b2Map.set(s.classId, cur);
  }
  const b2ByClass = [...b2Map.values()].map((c) => ({ ...c, byRoom: [...c.byRoom.values()] }));

  // ---- B3: theo tuần x loại phòng ----
  const b3Weeks = weekChunks.map((w) => ({
    label: w.label,
    byRoom: aggByRoom(allSessions.filter((s) => inRange(s, w.from, w.to)), { excludeOnline: true }),
  }));

  // ---- B4: tiền phòng tháng dương lịch, VAT vatB4 ----
  const b4Sessions = calSessions.filter((s) => held(s) && !s.isOnline);
  const b4ByRoom = aggByRoom(b4Sessions);
  const b4BeforeVat = b4ByRoom.reduce((s, r) => s + r.amount, 0);
  const b4Vat = Math.round((b4BeforeVat * vatB4) / 100);
  const b4 = {
    totalCount: b4Sessions.length,
    totalBeforeVat: b4BeforeVat,
    vat: b4Vat,
    totalAfterVat: b4BeforeVat + b4Vat,
    byRoom: b4ByRoom,
  };

  // ---- B5: chu kỳ 26 → 25, VAT vatRoom (buổi Vp tính 0đ trong B5) ----
  const sumB5 = (from: string, to: string) => {
    const list = allSessions.filter((s) => inRange(s, from, to) && held(s) && !s.isOnline);
    const byRoom = aggByRoom(list, { zeroOfficeCovered: true });
    const beforeVat = byRoom.reduce((s, r) => s + r.amount, 0);
    return { count: list.length, beforeVat, rows: byRoom };
  };
  const b5Prev = sumB5(cycleFrom, prevRange.to);
  const b5Current = sumB5(first, cycleTo);
  const b5BeforeVat = b5Prev.beforeVat + b5Current.beforeVat;
  const b5Vat = Math.round((b5BeforeVat * vatRoom) / 100);
  // Tiền văn phòng: Vp từ ngày 1 → 25 của tháng; chưa dùng = 32 − đã dùng.
  const officeUsed = allSessions.filter(
    (s) => s.officeCovered && s.date >= first && s.date <= cycleTo
  ).length;
  const officeUnused = Math.max(0, 32 - officeUsed);
  const b5 = {
    prev: { ...b5Prev, afterVat: Math.round((b5Prev.beforeVat * (100 + vatRoom)) / 100) },
    current: { ...b5Current, afterVat: Math.round((b5Current.beforeVat * (100 + vatRoom)) / 100) },
    office: { used: officeUsed, unused: officeUnused, amount: officeRent },
    totalBeforeVat: b5BeforeVat,
    vat: b5Vat,
    totalAfterVat: b5BeforeVat + b5Vat,
  };

  // ---- Orphans: override có classSessionId không thuộc slot nào ----
  const orphanOverrides = await prisma.sessionOverride.findMany({
    where: { date: { gte: parseDate(cycleFrom)!, lte: parseDate(last)! } },
    select: { id: true, classSessionId: true, kind: true, date: true },
  });
  const orphans = orphanOverrides
    .filter((o) => o.classSessionId == null || !slotIds.has(o.classSessionId))
    .map((o) => ({
      overrideId: o.id,
      classSessionId: o.classSessionId,
      className: "",
      date: fmtDate(o.date),
      reason:
        o.classSessionId == null
          ? `Override ${o.kind} không gắn vào buổi nào (classSessionId NULL)`
          : `Override ${o.kind} gắn vào slot #${o.classSessionId} không tồn tại`,
    }));

  return {
    month,
    weeks,
    b1: { byTeacher: b1ByTeacher, totals: b1Totals },
    b2: { byClass: b2ByClass },
    b3: { weeks: b3Weeks },
    b4,
    b5,
    orphans,
  };
}
