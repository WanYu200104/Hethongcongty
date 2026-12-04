import { generateSessions, type LedgerContext, type SessionOccurrence } from "./ledger";
import { fmtDate } from "./auth";

/**
 * Buổi học "đã diễn ra" của một lớp trong tháng, theo đúng hệ gốc
 * (server/src/logic.ts generateSessions + sessionsIn): slot mở theo tuần,
 * trừ ngày lễ toàn trung tâm / riêng lớp và buổi bị hủy bằng override,
 * cộng buổi bù/thêm; giáo viên của buổi = giáo viên dạy thay (override
 * substitute) nếu có, không thì giáo viên của buổi cố định (slot).
 *
 * Hai cột hệ gốc có trong DB nhưng chưa được backfill nên đang NULL ở dữ
 * liệu live — dùng fallback từ bản seed gốc cho tới khi cột được điền:
 *  - classes.startDate: ngày bắt đầu lớp (xem SEEDED_CLASS_START_DATES).
 *  - class_slots.teacherId: giáo viên buổi cố định (fallback: GV chính
 *    đầu tiên của lớp — khớp bản seed gốc cho cả 18 lớp, kể cả Toán 9 nâng
 *    cao có 2 GV chính, trong đó Trung là giáo viên buổi cố định).
 * Chỉ ảnh hưởng các tháng trước 10/2026 (mọi lớp bắt đầu 06–08/2026) và
 * số dư đối soát lũy kế; các tháng 10–12/2026 không đổi.
 */

/** Ngày bắt đầu lớp theo bản seed gốc của hệ thống cũ (server/src/seed.ts). */
export const SEEDED_CLASS_START_DATES: Record<string, string> = {
  "Toán 7": "2026-07-24",
  "Toán 8": "2026-07-09",
  "Toán 9": "2026-06-04",
  "Toán 10": "2026-07-24",
  "Toán 11A": "2026-07-06",
  "Toán 11B": "2026-07-01",
  "Toán 12": "2026-06-08",
  "Toán 6 nâng cao": "2026-08-02",
  "Toán 8 nâng cao": "2026-07-08",
  "Toán 9 nâng cao": "2026-06-02",
  "Văn 9 (1)": "2026-06-14",
  "Văn 9 (2)": "2026-06-14",
  "Anh văn 8 chuyên": "2026-07-07",
  "Anh văn 9 chuyên A": "2026-07-06",
  "Anh văn 9 chuyên B": "2026-07-09",
  "Anh văn 9 chuyên C": "2026-06-17",
  "Anh văn 9": "2026-07-06",
  "Anh văn 12": "2026-06-21",
};

export type ClassTeacherLite = {
  id: number;
  staffId: number;
  role: string;
  salaryPerSession: number;
};

export type SlotLite = {
  id: number;
  weekday: number;
  startTime: string;
  endTime: string;
  roomId: number;
  price?: number | null;
  teacherId?: number | null;
};

export type ClassLite = {
  id: number;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  slots: SlotLite[];
};

/** Ngày bắt đầu lớp: cột DB trước, fallback bản seed gốc. */
export function classStartDate(cls: { name: string; startDate: Date | null }): string | null {
  return fmtDate(cls.startDate) ?? SEEDED_CLASS_START_DATES[cls.name] ?? null;
}

/**
 * Giáo viên buổi cố định của lớp (chủ đối soát ở hệ gốc): slot.teacherId
 * nếu đã điền, không thì GV chính đầu tiên của lớp (id classTeacher nhỏ nhất).
 */
export function slotTeacherId(
  slots: { id: number; teacherId?: number | null }[],
  teachers: ClassTeacherLite[],
): number | null {
  const fromSlot = slots.find((s) => s.teacherId != null)?.teacherId ?? null;
  if (fromSlot != null) return fromSlot;
  const mains = teachers
    .filter((t) => t.role === "GV chính")
    .sort((a, b) => a.id - b.id);
  return mains[0]?.staffId ?? null;
}

/** Lớp liên kết có giáo viên này là chủ đối soát không (hệ gốc: slot teacher). */
export function isSettlementOwner(
  clsType: string,
  slots: { id: number; teacherId?: number | null }[],
  teachers: ClassTeacherLite[],
  staffId: number,
): boolean {
  if (clsType !== "lien_ket" && clsType !== "Liên kết") return false;
  // Ưu tiên slot.teacherId đã điền (đúng hệ gốc); chưa điền thì so với GV chính đầu tiên.
  if (slots.some((s) => s.teacherId === staffId)) return true;
  if (slots.some((s) => s.teacherId != null)) return false;
  return slotTeacherId(slots, teachers) === staffId;
}

export type HeldSession = SessionOccurrence & {
  /** Giáo viên dạy buổi này: dạy thay (override) nếu có, không thì GV buổi cố định. */
  teacherId: number | null;
};

/**
 * Các buổi đã diễn ra của lớp trong tháng (không hủy, không lễ — đúng tập
 * buổi hệ gốc dùng cho báo cáo/đối soát), kèm giáo viên từng buổi.
 * generateSessions của ledger đã loại buổi hủy/lễ bằng cờ isCancelled
 * (buổi hủy bằng override vốn bị loại ngay khi sinh ở hệ gốc).
 */
export async function heldSessions(
  cls: ClassLite,
  teachers: ClassTeacherLite[],
  month: string,
  ctx?: LedgerContext,
): Promise<HeldSession[]> {
  const start = classStartDate(cls);
  const end = fmtDate(cls.endDate);
  const fallbackTeacher = slotTeacherId(cls.slots, teachers);
  const slotTeacher = new Map(cls.slots.map((s) => [s.id, s.teacherId ?? null]));
  const all = await generateSessions(cls, month, undefined, ctx);
  return all
    .filter((s) => !s.isCancelled)
    .filter((s) => (start == null || s.date >= start) && (end == null || s.date <= end))
    .map((s) => ({
      ...s,
      teacherId: s.teacherId ?? slotTeacher.get(s.classSessionId) ?? fallbackTeacher,
    }));
}

/**
 * Lương/buổi của một nhân sự ở một lớp (hệ gốc teacherSalaryFor): lương
 * riêng trong classTeachers (vai trò khác Trợ giảng), không có thì lương
 * mặc định của nhân sự.
 */
export function teacherSalaryFor(
  teachers: ClassTeacherLite[],
  staff: { salaryPerSession: number } | null,
  staffId: number | null,
): number {
  if (staffId == null) return 0;
  const ct = teachers.find((t) => t.staffId === staffId && t.role !== "Trợ giảng");
  if (ct) return ct.salaryPerSession;
  return staff?.salaryPerSession ?? 0;
}

/** Trợ giảng của lớp (hệ gốc tasOf). */
export function tasOf(teachers: ClassTeacherLite[]): ClassTeacherLite[] {
  return teachers.filter((t) => t.role === "Trợ giảng");
}
