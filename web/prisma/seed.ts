// Seed — cấu trúc (settings, phòng, nhân sự, lớp, ngày lễ, tài khoản admin)
// + dữ liệu thật (seed-data.ts: học sinh / ghi danh / tiền / điểm danh / overrides
// + tài khoản phannguyendangkhoa), đọc từ prisma/data/data-*.json.
// Idempotent: chạy lại không trùng lặp (upsert theo unique key / id).
// Cuối seed-data.ts có assertions — lệch mốc dữ liệu thật thì seed dừng lại.
import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { seedRealData } from "./seed-data";

const prisma = new PrismaClient();

function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
}

const SETTINGS: Record<string, string> = {
  orgName: "Công ty TNHH Đào tạo Đắc Thành",
  defaultTuition: "300000",
  vatTeacher: "10",
  vatRoom: "8",
  vatB4: "10",
  officeRent: "12800000",
  officeSessionRate: "400000",
  taSalary: "375000",
  refundBeforeFirst: "100",
  refundAfter12: "50",
  refundAfter3Plus: "0",
  refundThreshold1: "0",
  refundThreshold2: "2",
  mgmtFeeDefault: "10",
  cycleDay: "25",
};

const ROOMS = [
  { name: "Hội trường", gridLabel: "P.80", defaultPrice: 1100000 },
  { name: "Phòng 5", gridLabel: "P.40", defaultPrice: 600000 },
  { name: "Phòng 6", gridLabel: "P.40", defaultPrice: 600000 },
  { name: "Phòng 4", gridLabel: "P.20", defaultPrice: 400000 },
  { name: "Phòng 4 - VP", gridLabel: "P.20", defaultPrice: 0 },
];

type StaffSeed = {
  name: string;
  role: string;
  subjects: string[];
  salaryPerSession: number;
  mgmtFeePercent: number | null;
  status?: string;
  bankAccount?: string;
  bankName?: string;
  bankHolder?: string;
};

const STAFF: StaffSeed[] = [
  { name: "Nguyễn Chí Trung", role: "Giáo viên", subjects: ["Toán"], salaryPerSession: 1500000, mgmtFeePercent: 10 },
  { name: "Đoàn Thị Hải Lý", role: "Giáo viên", subjects: ["Văn"], salaryPerSession: 1000000, mgmtFeePercent: 10 },
  { name: "Nguyễn Tuấn Anh", role: "Giáo viên", subjects: ["Anh văn"], salaryPerSession: 1500000, mgmtFeePercent: 12.5 },
  { name: "Nguyễn Thị Thanh Tâm", role: "Giáo viên", subjects: ["Anh văn"], salaryPerSession: 2000000, mgmtFeePercent: null },
  { name: "Lê Thị Bích Đào", role: "Trợ giảng", subjects: ["Toán"], salaryPerSession: 375000, mgmtFeePercent: null, status: "Đã nghỉ" },
  { name: "Phan Lê Phi Lâm", role: "Trợ giảng", subjects: ["Toán"], salaryPerSession: 375000, mgmtFeePercent: null },
  { name: "Phạm Thị Phương Thảo", role: "Trợ giảng", subjects: [], salaryPerSession: 375000, mgmtFeePercent: null },
  { name: "Phan Nguyễn Đăng Khoa", role: "Trợ giảng", subjects: ["Toán"], salaryPerSession: 375000, mgmtFeePercent: null, bankAccount: "1040357286", bankName: "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)", bankHolder: "PHAN NGUYEN DANG KHOA" },
  { name: "Nguyễn Quốc Bảo Ân", role: "Trợ giảng", subjects: [], salaryPerSession: 375000, mgmtFeePercent: null },
  { name: "Trần Kỳ Bách", role: "Trợ giảng", subjects: [], salaryPerSession: 375000, mgmtFeePercent: null },
  { name: "Phạm Hà Kim Ngân", role: "Trợ giảng", subjects: ["Toán"], salaryPerSession: 375000, mgmtFeePercent: null },
];

// Phòng / lịch / giáo viên của 18 lớp lấy theo dữ liệu thật từ artifact gốc
// (đọc ngày 2026-12-03, xem prisma/data/data-master.json). Giá phòng theo slot:
// chỉ Anh văn 9 chuyên A khác giá mặc định của phòng — Hội trường 800.000đ
// thay vì 1.100.000đ (đối chiếu data-master.json: 17/18 slot còn lại bằng đúng
// room.defaultPrice nên để price null = dùng giá mặc định của phòng).
// Thứ: 0=CN .. 6=T7.
type ClassSeed = {
  name: string;
  subject: string;
  grade: number;
  type: string;
  tuition: number;
  weekday: number;
  startTime: string;
  endTime: string;
  room: string;
  price?: number;
  teachers: { name: string; role: string; salary: number }[];
};

const CLASSES: ClassSeed[] = [
  { name: "Toán 7", subject: "Toán", grade: 7, type: "Liên kết", tuition: 300000, weekday: 5, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1000000 }, { name: "Phan Lê Phi Lâm", role: "GV phụ", salary: 1000000 }, { name: "Phạm Hà Kim Ngân", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 8", subject: "Toán", grade: 8, type: "Liên kết", tuition: 300000, weekday: 4, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Phan Lê Phi Lâm", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 9", subject: "Toán", grade: 9, type: "Liên kết", tuition: 300000, weekday: 4, startTime: "17:30", endTime: "20:00", room: "Phòng 5", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Phan Lê Phi Lâm", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 10", subject: "Toán", grade: 10, type: "Liên kết", tuition: 300000, weekday: 5, startTime: "17:30", endTime: "20:30", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Lê Thị Bích Đào", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 11A", subject: "Toán", grade: 11, type: "Liên kết", tuition: 300000, weekday: 1, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Lê Thị Bích Đào", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 11B", subject: "Toán", grade: 11, type: "Liên kết", tuition: 300000, weekday: 3, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Phan Lê Phi Lâm", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 12", subject: "Toán", grade: 12, type: "Liên kết", tuition: 300000, weekday: 1, startTime: "17:30", endTime: "20:00", room: "Phòng 6", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Lê Thị Bích Đào", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 6 nâng cao", subject: "Toán", grade: 6, type: "Liên kết", tuition: 300000, weekday: 0, startTime: "13:30", endTime: "16:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }] },
  { name: "Toán 8 nâng cao", subject: "Toán", grade: 8, type: "Liên kết", tuition: 300000, weekday: 3, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 1500000 }, { name: "Phan Lê Phi Lâm", role: "Trợ giảng", salary: 375000 }] },
  { name: "Toán 9 nâng cao", subject: "Toán", grade: 9, type: "Liên kết", tuition: 300000, weekday: 2, startTime: "17:30", endTime: "20:00", room: "Phòng 5", teachers: [{ name: "Nguyễn Chí Trung", role: "GV chính", salary: 2000000 }, { name: "Phan Lê Phi Lâm", role: "GV chính", salary: 2000000 }, { name: "Phan Nguyễn Đăng Khoa", role: "Trợ giảng", salary: 375000 }] },
  { name: "Văn 9 (1)", subject: "Văn", grade: 9, type: "Liên kết", tuition: 300000, weekday: 0, startTime: "13:30", endTime: "16:00", room: "Hội trường", teachers: [{ name: "Đoàn Thị Hải Lý", role: "GV chính", salary: 1000000 }] },
  { name: "Văn 9 (2)", subject: "Văn", grade: 9, type: "Liên kết", tuition: 300000, weekday: 0, startTime: "16:30", endTime: "19:00", room: "Phòng 5", teachers: [{ name: "Đoàn Thị Hải Lý", role: "GV chính", salary: 1000000 }] },
  { name: "Anh văn 8 chuyên", subject: "Anh văn", grade: 8, type: "Liên kết", tuition: 300000, weekday: 2, startTime: "17:35", endTime: "19:35", room: "Phòng 6", teachers: [{ name: "Nguyễn Tuấn Anh", role: "GV chính", salary: 1500000 }] },
  { name: "Anh văn 9 chuyên A", subject: "Anh văn", grade: 9, type: "Liên kết", tuition: 300000, weekday: 1, startTime: "17:35", endTime: "19:35", room: "Hội trường", price: 800000, teachers: [{ name: "Nguyễn Tuấn Anh", role: "GV chính", salary: 1500000 }] },
  { name: "Anh văn 9 chuyên B", subject: "Anh văn", grade: 9, type: "Liên kết", tuition: 300000, weekday: 4, startTime: "17:35", endTime: "19:35", room: "Hội trường", teachers: [{ name: "Nguyễn Tuấn Anh", role: "GV chính", salary: 1500000 }] },
  { name: "Anh văn 9 chuyên C", subject: "Anh văn", grade: 9, type: "Tự mở", tuition: 375000, weekday: 3, startTime: "17:30", endTime: "20:30", room: "Phòng 4", teachers: [{ name: "Nguyễn Thị Thanh Tâm", role: "GV chính", salary: 2000000 }] },
  { name: "Anh văn 9", subject: "Anh văn", grade: 9, type: "Tự mở", tuition: 300000, weekday: 1, startTime: "17:30", endTime: "20:00", room: "Phòng 4", teachers: [{ name: "Nguyễn Thị Thanh Tâm", role: "GV chính", salary: 2000000 }] },
  { name: "Anh văn 12", subject: "Anh văn", grade: 12, type: "Tự mở", tuition: 300000, weekday: 0, startTime: "13:30", endTime: "16:00", room: "Phòng 5", teachers: [{ name: "Nguyễn Thị Thanh Tâm", role: "GV chính", salary: 2000000 }] },
];

const HOLIDAYS = [
  { date: "2026-08-31", name: "Nghỉ toàn trung tâm" },
  { date: "2026-09-01", name: "Nghỉ toàn trung tâm" },
  { date: "2026-09-02", name: "Quốc khánh" },
  { date: "2026-11-20", name: "Nghỉ toàn trung tâm" },
  { date: "2026-11-24", name: "Nghỉ toàn trung tâm" },
];

const ALL_PERMISSIONS = ["classes", "tuitionStats", "attendance", "acceptance", "staff", "staffAttendance", "report", "settlement", "settings", "accounts"];

async function main() {
  for (const [key, value] of Object.entries(SETTINGS)) {
    await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }

  const roomByName = new Map<string, number>();
  for (const r of ROOMS) {
    const existing = await prisma.room.findFirst({ where: { name: r.name } });
    const room = existing ?? (await prisma.room.create({ data: r }));
    roomByName.set(r.name, room.id);
  }

  const staffByName = new Map<string, number>();
  for (const s of STAFF) {
    const existing = await prisma.staff.findFirst({ where: { name: s.name } });
    const data = {
      name: s.name,
      role: s.role,
      subjects: s.subjects,
      salaryPerSession: s.salaryPerSession,
      mgmtFeePercent: s.mgmtFeePercent,
      status: s.status ?? "Đang làm việc",
      bankAccount: s.bankAccount ?? null,
      bankName: s.bankName ?? null,
      bankHolder: s.bankHolder ?? null,
    };
    const staff = existing
      ? await prisma.staff.update({ where: { id: existing.id }, data })
      : await prisma.staff.create({ data });
    staffByName.set(s.name, staff.id);
  }

  for (const c of CLASSES) {
    const roomId = roomByName.get(c.room)!;
    const existing = await prisma.class.findFirst({ where: { name: c.name } });
    const cls = existing
      ? await prisma.class.update({
          where: { id: existing.id },
          data: { subject: c.subject, grade: c.grade, type: c.type, defaultTuitionPerSession: c.tuition },
        })
      : await prisma.class.create({
          data: { name: c.name, subject: c.subject, grade: c.grade, type: c.type, defaultTuitionPerSession: c.tuition },
        });
    // Slot: giữ id nếu đã có (không xóa/tạo lại — tránh orphan override).
    const slot = await prisma.classSlot.findFirst({ where: { classId: cls.id } });
    if (slot) {
      await prisma.classSlot.update({
        where: { id: slot.id },
        data: { weekday: c.weekday, startTime: c.startTime, endTime: c.endTime, roomId, price: c.price ?? null },
      });
    } else {
      await prisma.classSlot.create({ data: { classId: cls.id, weekday: c.weekday, startTime: c.startTime, endTime: c.endTime, roomId, price: c.price ?? null } });
    }
    for (const t of c.teachers) {
      const staffId = staffByName.get(t.name)!;
      await prisma.classTeacher.upsert({
        where: { classId_staffId: { classId: cls.id, staffId } },
        update: { role: t.role, salaryPerSession: t.salary },
        create: { classId: cls.id, staffId, role: t.role, salaryPerSession: t.salary },
      });
    }
  }

  for (const h of HOLIDAYS) {
    const date = new Date(`${h.date}T00:00:00.000Z`);
    const existing = await prisma.holiday.findFirst({ where: { date, classId: null } });
    if (!existing) await prisma.holiday.create({ data: { date, name: h.name, classId: null } });
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Dt@ChangeMe2026!";
  const salt = crypto.randomBytes(16).toString("hex");
  const existingAdmin = await prisma.account.findUnique({ where: { username: "admin" } });
  if (!existingAdmin) {
    await prisma.account.create({
      data: {
        username: "admin",
        passwordSalt: salt,
        passwordHash: hashPassword(adminPassword, salt),
        staffId: null,
        permissions: ALL_PERMISSIONS,
      },
    });
  }
  // Dữ liệu thật (324 HS / 378 ghi danh / 341 khoản / 3.105 điểm danh / 12 overrides
  // + tài khoản phannguyendangkhoa) — xem prisma/seed-data.ts. Chạy sau phần cấu trúc
  // vì cần classes/rooms/staff/holidays/admin đã có sẵn.
  await seedRealData(prisma);
  console.log("Seed xong: settings, rooms, staff, classes, holidays, admin.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
