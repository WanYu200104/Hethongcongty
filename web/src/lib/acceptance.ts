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

function aggByRoom(sessions: AcceptanceDaySession[], opts?: { excludeOnline?: boolean }): RoomAgg[] {
  const map = new Map<string, RoomAgg>();
  for (const s of sessions) {
    if (s.isCancelled) continue;
    if (opts?.excludeOnline && s.isOnline) continue;
    const amount = s.isOnline ? 0 : s.price;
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
 *   "Tháng trước còn lại" + "Phát sinh trong tháng", theo đúng hệ gốc:
 *   mỗi mục gộp theo loại phòng + đơn giá, trừ buổi phòng nhỏ đã chuyển
 *   sang Vp; dòng "P.20 (Vp)" (buổi dùng văn phòng) và dòng
 *   "Phòng 4 - VP (Chưa khai thác)" (suất văn phòng chưa dùng) tính theo
 *   giá quy đổi officeSessionRate/buổi — 0đ ở phần tháng trước, có giá ở
 *   phần phát sinh — cộng lại đúng bằng officeRent. TỔNG B5 BAO GỒM tiền
 *   văn phòng (không còn mục "Tiền văn phòng cố định" riêng). Buổi Vp
 *   trong "Tháng trước còn lại" tính 0đ vì đã nằm trong tiền thuê văn
 *   phòng cố định của tháng trước.
 * - Vp: mỗi ngày chọn 1 buổi phòng nhỏ (giá phòng = officeSessionRate) —
 *   ưu tiên lớp tự mở, rồi lớp ít HS nhất (hòa: giờ sớm nhất). Buổi Vp
 *   hiện nhãn "Phòng 4 - VP" trên lưới; B1–B4 vẫn tính đủ đơn giá phòng
 *   như mọi buổi khác (quy tắc hệ gốc).
 * - Buổi hủy: hiện trong lưới, không tính tổng. Buổi online: tính ở B1, loại khỏi B4.
 */
export async function computeAcceptance(month: string) {
  const [y, m] = month.split("-").map(Number);
  const prev = prevMonth(month);
  const { from: first, to: last } = monthRange(month);
  const prevRange = monthRange(prev);
  const cycleFrom = `${prev}-26`;
  const cycleTo = `${month}-25`;

  const [classes, rooms, vatB4, vatRoom, officeRent, officeRate] = await Promise.all([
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
    getSettingNum("officeSessionRate"),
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
    // Sinh từ ngày 1 tháng trước (không chỉ từ 26): B5 cần số buổi văn
    // phòng đã dùng trong CẢ tháng dương lịch trước để tính suất "Chưa
    // khai thác" của phần "Tháng trước còn lại". Lưới/B1–B4 lọc theo
    // khoảng riêng của chúng nên không đổi.
    const generated = await generateSessions(cls, month, { from: prevRange.from, to: last }, ctx);
    return generated.map((s) => {
      const teacherName = s.teacherId ? staffById.get(s.teacherId) ?? "" : mainTeacher?.staff.name ?? "";
      return { ...s, classId: cls.id, className: cls.name, teacherName, officeCovered: false };
    });
  });
  const allSessions: AcceptanceDaySession[] = perClass.flat();

  // Phòng văn phòng = phòng có đơn giá 0 (tên lấy từ dữ liệu, không ghi
  // cứng — hệ gốc). Trong dữ liệu hiện tại không có slot nào dùng Phòng 4
  // - VP nên không có buổi xếp thẳng vào văn phòng; mọi buổi văn phòng đều
  // là buổi phòng nhỏ được trừ theo quy tắc mỗi ngày một buổi dưới đây.
  const officeRoom = (() => {
    const zeroRooms = rooms.filter((r) => r.defaultPrice === 0);
    const slotRoomIds = new Set(classes.flatMap((c) => c.slots.map((s) => s.roomId)));
    return zeroRooms.find((r) => slotRoomIds.has(r.id)) ?? zeroRooms[0];
  })();
  const officeRoomName = officeRoom?.name ?? "Văn phòng";
  const officeRoomAppears =
    officeRoom != null &&
    (classes.some((c) => c.slots.some((s) => s.roomId === officeRoom.id)) ||
      allSessions.some((s) => s.roomId === officeRoom.id));
  const isOfficeSession = (s: AcceptanceDaySession) =>
    !s.isOnline && officeRoom != null && s.roomId === officeRoom.id;
  const officeSlots = officeRate > 0 ? Math.round(officeRent / officeRate) : 0;

  // Sĩ số hiện tại của từng lớp (ghi danh Đang học / Bảo lưu / Chưa học —
  // cùng định nghĩa với cột sĩ số ở danh sách lớp, hệ gốc). Dùng để chọn
  // buổi phòng nhỏ được trừ vào tiền văn phòng trong B5.
  const studentCountOn = (classId: number): number => {
    const cls = classById.get(classId);
    if (!cls) return 0;
    return cls.enrollments.filter(
      (e) => e.status === "Đang học" || e.status === "Bảo lưu" || e.status === "Chưa học",
    ).length;
  };

  // Chọn buổi Vp mỗi ngày (hệ gốc): buổi phòng nhỏ = buổi có đơn giá phòng
  // bằng giá quy đổi 1 buổi văn phòng (mặc định 400.000đ), không tính buổi
  // online hay buổi đã xếp thẳng vào phòng văn phòng. Ưu tiên lớp tự mở;
  // nếu ngày đó không có lớp tự mở thì chọn lớp ít học sinh hơn, hòa thì
  // buổi sớm nhất trong ngày. Buổi được chọn không đổi tổng tiền B5, chỉ
  // đổi lớp nào được tính là học ở Phòng 4 - VP.
  const isSmallRoomSession = (s: AcceptanceDaySession) =>
    !s.isOnline && !isOfficeSession(s) && officeRate > 0 && s.price === officeRate;
  const byDate = new Map<string, AcceptanceDaySession[]>();
  for (const s of allSessions) {
    if (s.isCancelled) continue;
    const arr = byDate.get(s.date) ?? [];
    arr.push(s);
    byDate.set(s.date, arr);
  }
  for (const [date, list] of byDate) {
    const small = list.filter(isSmallRoomSession);
    if (!small.length) continue;
    const selfOpened = small.filter((s) => classById.get(s.classId)?.type === "Tự mở");
    let chosen: AcceptanceDaySession;
    if (selfOpened.length) {
      chosen = selfOpened.sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
    } else {
      chosen = small
        .map((s) => ({ s, n: studentCountOn(s.classId) }))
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

  // ---- B5: chu kỳ 26 → 25, VAT vatRoom — theo đúng hệ gốc ----
  // Hai phần "Tháng trước còn lại" (26 tháng trước → cuối tháng trước) và
  // "Phát sinh trong tháng" (1 → 25). Mỗi phần gộp theo loại phòng + đơn
  // giá, trừ buổi phòng nhỏ đã chuyển sang Vp; dòng Vp và dòng suất chưa
  // dùng tính theo giá quy đổi officeSessionRate: phần tháng trước 0đ, phần
  // phát sinh có giá; hai dòng cộng lại đúng bằng officeRent. Tổng B5 BAO
  // GỒM tiền văn phòng (không còn mục "Tiền văn phòng cố định" riêng).
  const withVatRoom = (amount: number) => Math.round((amount * (100 + vatRoom)) / 100);
  type B5Row = {
    key: string;
    label: string;
    count: number;
    unitPrice: number | null;
    vatPercent: number;
    amountBeforeVat: number;
    amountAfterVat: number;
    note: string;
  };
  const buildB5Section = (from: string, to: string, isPrev: boolean, officeUsed: number) => {
    const list = allSessions.filter((s) => inRange(s, from, to) && held(s));
    const covered = list.filter((s) => s.officeCovered);
    const coveredByKey = new Map<string, number>();
    for (const s of covered) {
      const k = `${s.roomLabel || s.roomName}|${s.price}`;
      coveredByKey.set(k, (coveredByKey.get(k) ?? 0) + 1);
    }
    // Gộp theo loại phòng + đơn giá, bỏ buổi online và buổi văn phòng trực
    // tiếp (buổi văn phòng vào dòng Vp bên dưới, không vào dòng phòng).
    const grouped = new Map<string, { key: string; label: string; unitPrice: number; count: number; amount: number }>();
    for (const s of list) {
      if (s.isOnline || isOfficeSession(s)) continue;
      const key = `${s.roomLabel || s.roomName}|${s.price}`;
      const cur = grouped.get(key) ?? {
        key,
        label: `${s.roomLabel || s.roomName} (${s.price.toLocaleString("vi-VN")}đ)`,
        unitPrice: s.price,
        count: 0,
        amount: 0,
      };
      cur.count += 1;
      cur.amount += s.price;
      grouped.set(key, cur);
    }
    const rows: B5Row[] = [...grouped.values()]
      .sort((a, b) => b.unitPrice - a.unitPrice || a.label.localeCompare(b.label))
      .map((g) => {
        const coveredHere = coveredByKey.get(g.key) ?? 0;
        const count = g.count - coveredHere;
        const amount = g.amount - coveredHere * g.unitPrice;
        return {
          key: g.key,
          label: g.label,
          count,
          unitPrice: g.unitPrice,
          vatPercent: vatRoom,
          amountBeforeVat: amount,
          amountAfterVat: withVatRoom(amount),
          note:
            coveredHere > 0
              ? `${coveredHere} buổi được trừ vào tiền văn phòng theo quy tắc mỗi ngày một buổi phòng nhỏ, tính ở dòng Vp bên dưới.`
              : "",
        };
      });
    // Dòng buổi dùng văn phòng (Vp): buổi xếp thẳng vào phòng văn phòng
    // cộng buổi phòng nhỏ được trừ theo quy tắc mỗi ngày một buổi.
    const vpCount = list.filter(isOfficeSession).length + covered.length;
    if (vpCount > 0) {
      const vpLabel = officeRoomAppears
        ? `${officeRoom!.gridLabel} (Văn phòng)`
        : `${covered[0]?.roomLabel || covered[0]?.roomName || "P.20"} (Vp)`;
      if (isPrev) {
        rows.push({
          key: "vp",
          label: vpLabel,
          count: vpCount,
          unitPrice: null,
          vatPercent: vatRoom,
          amountBeforeVat: 0,
          amountAfterVat: 0,
          note: "Đã tính trong tiền thuê văn phòng cố định của tháng trước.",
        });
      } else {
        const amount = vpCount * officeRate;
        rows.push({
          key: "vp",
          label: vpLabel,
          count: vpCount,
          unitPrice: officeRate,
          vatPercent: vatRoom,
          amountBeforeVat: amount,
          amountAfterVat: withVatRoom(amount),
          note:
            covered.length > 0
              ? "Mỗi ngày, một buổi dùng phòng nhỏ được trừ vào tiền văn phòng nên không tính tiền phòng ở dòng phòng nhỏ. Buổi được trừ ưu tiên lớp tự mở; ngày không có lớp tự mở thì chọn lớp ít học sinh hơn."
              : "",
        });
      }
    }
    // Dòng suất văn phòng chưa dùng (bù cho đủ tiền thuê văn phòng cố định).
    if (officeSlots > 0) {
      const unused = Math.max(0, officeSlots - officeUsed);
      if (isPrev) {
        rows.push({
          key: "phong4-prev",
          label: `${officeRoomName} (Chưa khai thác)`,
          count: unused,
          unitPrice: null,
          vatPercent: vatRoom,
          amountBeforeVat: 0,
          amountAfterVat: 0,
          note: "Suất văn phòng tháng trước chưa dùng; đã nằm trong tiền thuê văn phòng cố định tháng trước.",
        });
      } else {
        const amount = unused * officeRate;
        rows.push({
          key: "phong4",
          label: `${officeRoomName} (Chưa khai thác)`,
          count: unused,
          unitPrice: officeRate,
          vatPercent: vatRoom,
          amountBeforeVat: amount,
          amountAfterVat: withVatRoom(amount),
          note: "Không phải số chưa khai thác trong tháng. Chỉ là phần bù còn lại cần phải trả trong tháng sau khi trừ số buổi sử dụng từ 26 tháng trước đến 25 tháng này.",
        });
      }
    }
    return {
      from,
      to,
      rows,
      totalBeforeVat: rows.reduce((s, r) => s + r.amountBeforeVat, 0),
      totalAfterVat: rows.reduce((s, r) => s + r.amountAfterVat, 0),
    };
  };
  // Số buổi dùng văn phòng của một khoảng ngày: buổi xếp thẳng vào phòng
  // văn phòng cộng buổi phòng nhỏ được trừ theo quy tắc mỗi ngày một buổi.
  const officeUsedOf = (from: string, to: string) =>
    allSessions.filter((s) => inRange(s, from, to) && held(s) && (isOfficeSession(s) || s.officeCovered)).length;
  const officeUsedCur = officeUsedOf(first, cycleTo);
  const prevMonthOfficeUsed = officeUsedOf(prevRange.from, prevRange.to);
  const b5Prev = buildB5Section(cycleFrom, prevRange.to, true, prevMonthOfficeUsed);
  const b5Current = buildB5Section(first, cycleTo, false, officeUsedCur);
  const officeUnusedCur = Math.max(0, officeSlots - officeUsedCur);
  const b5TotalBeforeVat = b5Prev.totalBeforeVat + b5Current.totalBeforeVat;
  const b5TotalAfterVat = b5Prev.totalAfterVat + b5Current.totalAfterVat;
  // Phần đuôi sau ngày chốt (26 → cuối tháng): không vào B5, chuyển chu kỳ sau.
  const tailList = allSessions.filter((s) => s.date > cycleTo && s.date <= last && held(s) && !s.isOnline);
  const b5 = {
    cycleStart: cycleFrom,
    cycleEnd: cycleTo,
    prev: b5Prev,
    current: b5Current,
    officeRate,
    officeSlots,
    officeRent,
    officeRoomName,
    officeUsedCount: officeUsedCur,
    officeUnusedCount: officeUnusedCur,
    officeAmount: (officeUsedCur + officeUnusedCur) * officeRate,
    totalBeforeVat: b5TotalBeforeVat,
    vatPercent: vatRoom,
    vat: b5TotalAfterVat - b5TotalBeforeVat,
    totalAfterVat: b5TotalAfterVat,
    tailStart: `${month}-26`,
    tailEnd: last,
    tailCount: tailList.filter((s) => s.price > 0).length,
    tailAmount: tailList.reduce((sum, s) => sum + s.price, 0),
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
