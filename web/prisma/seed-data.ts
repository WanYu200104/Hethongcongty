// Seed dữ liệu thật — học sinh / ghi danh / khoản đóng / điểm danh / overrides
// + 2 tài khoản (admin + phannguyendangkhoa).
//
// Nguồn: prisma/data/data-*.json (đọc ngày 2026-12-03 từ hệ thống gốc).
// KHÔNG copy hash mật khẩu thật: cả 2 tài khoản được tạo lại với mật khẩu
// mặc định (xem dưới), bắt buộc đổi sau lần đăng nhập đầu.
// Idempotent: chạy lại không trùng (upsert theo code / id / unique key).
// Cuối hàm có ASSERTIONS — lệch bất kỳ mốc nào thì throw, seed dừng lại.
import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
}

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");

function loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8")) as T;
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  return new Date(`${iso}T00:00:00.000Z`);
}

type StudentJson = {
  origId: number;
  code: string;
  name: string;
  school: string | null;
  phone: string | null;
  parentName: string | null;
  parentPhone: string | null;
  address: string | null;
  status: string;
  enrollments: {
    className: string;
    startDate: string | null;
    endDate: string | null;
    status: string;
    note: string | null;
  }[];
};

type PaymentJson = {
  origId: number;
  studentCode: string;
  className: string;
  amount: number;
  date: string;
  method: string;
  note: string | null;
};

type AttendanceJson = {
  studentCode: string;
  className: string;
  date: string;
  status: string;
};

type OverrideJson = {
  origId: number;
  origClassSessionId: number | null;
  className: string;
  date: string;
  kind: string;
  note: string | null;
};

// Mốc kiểm chứng (đã xác minh từ file JSON, 2026-12-03).
const EXPECT = {
  students: 324,
  enrollments: 378,
  payments: 341,
  totalAmount: 858175000,
  byMethod: { "Chuyển khoản": 513950000, "Tiền mặt": 335225000, "Thầy/Cô": 9000000 } as Record<string, number>,
  attendance: 3105,
  overrides: 12,
  holidays: 5,
  staff: 11,
  classes: 18,
};

// Tài khoản phannguyendangkhoa trong hệ gốc có quyền
// ["studentAttendance", "attendance", "acceptance"]; hệ mới không có key
// "studentAttendance" (điểm danh HS là "attendance"), nên map sang 2 quyền
// tương đương dưới đây. Admin giữ toàn quyền (ALL_PERMISSIONS của hệ mới).
const KHOA_PERMISSIONS = ["attendance", "acceptance"];
const ALL_PERMISSIONS = [
  "classes",
  "tuitionStats",
  "attendance",
  "acceptance",
  "staff",
  "staffAttendance",
  "report",
  "settlement",
  "settings",
  "accounts",
];

async function resetSequence(prisma: PrismaClient, table: string) {
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('${table}','id'), COALESCE((SELECT MAX(id) FROM "${table}"), 1))`
  );
}

export async function seedRealData(prisma: PrismaClient): Promise<void> {
  const students = loadJson<StudentJson[]>("data-students.json");
  const payments = loadJson<PaymentJson[]>("data-payments.json");
  const attendance = loadJson<AttendanceJson[]>("data-attendance.json");
  const overrides = loadJson<OverrideJson[]>("data-overrides.json");

  // ---- Lớp (đã seed ở phần cấu trúc) ----
  const classes = await prisma.class.findMany({ include: { slots: true } });
  const classByName = new Map(classes.map((c) => [c.name, c]));
  for (const s of students) {
    for (const e of s.enrollments) {
      if (!classByName.has(e.className)) {
        throw new Error(`seedRealData: lớp không tồn tại: "${e.className}" (học sinh ${s.code})`);
      }
    }
  }

  // ---- Học sinh (id gốc 1–325, thiếu 213) ----
  for (const s of students) {
    const data = {
      code: s.code,
      name: s.name,
      school: s.school || null,
      phone: s.phone || null,
      parentName: s.parentName || null,
      parentPhone: s.parentPhone || null,
      address: s.address || null,
      status: s.status,
    };
    await prisma.student.upsert({
      where: { code: s.code },
      update: data,
      create: { id: s.origId, ...data },
    });
  }
  await resetSequence(prisma, "students");
  const studentByCode = new Map(
    (await prisma.student.findMany()).map((s) => [s.code, s.id])
  );

  // ---- Ghi danh ----
  // key: studentId|classId -> enrollmentId (mỗi (HS, lớp) tối đa 1 ghi danh).
  const enrollmentByKey = new Map<string, number>();
  for (const s of students) {
    const studentId = studentByCode.get(s.code)!;
    for (const e of s.enrollments) {
      const cls = classByName.get(e.className)!;
      const key = `${studentId}|${cls.id}`;
      if (enrollmentByKey.has(key)) {
        throw new Error(`seedRealData: trùng ghi danh (${s.code}, ${e.className}) trong data`);
      }
      const data = {
        studentId,
        classId: cls.id,
        startDate: toDate(e.startDate),
        endDate: toDate(e.endDate),
        status: e.status,
        note: e.note || null,
      };
      const existing = await prisma.enrollment.findFirst({ where: { studentId, classId: cls.id } });
      const enr = existing
        ? await prisma.enrollment.update({ where: { id: existing.id }, data })
        : await prisma.enrollment.create({ data });
      enrollmentByKey.set(key, enr.id);
    }
  }

  const resolveEnrollment = (studentCode: string, className: string): number => {
    const studentId = studentByCode.get(studentCode);
    if (!studentId) throw new Error(`seedRealData: mã HS không tồn tại: ${studentCode}`);
    const cls = classByName.get(className);
    if (!cls) throw new Error(`seedRealData: lớp không tồn tại: "${className}" (HS ${studentCode})`);
    const id = enrollmentByKey.get(`${studentId}|${cls.id}`);
    if (!id) {
      throw new Error(`seedRealData: không có ghi danh (${studentCode}, ${className}) — không tự gán khoản/điểm danh`);
    }
    return id;
  };

  // ---- KIỂM TRA RIÊNG: 5 khoản AV9C của Hoàng Mạc Nguyên (HS-0125) ----
  // 1,5tr các ngày 16/06, 22/07, 26/08, 23/10, 30/10 phải gắn vào ghi danh
  // AV9C của HS-0125. Không gắn được thì dừng, không bỏ qua.
  const hmnAv9c = payments.filter((p) => p.studentCode === "HS-0125" && p.className === "Anh văn 9 chuyên C");
  if (hmnAv9c.length !== 5) {
    throw new Error(`seedRealData: Hoàng Mạc Nguyên / AV9C phải có đúng 5 khoản, thấy ${hmnAv9c.length}`);
  }
  resolveEnrollment("HS-0125", "Anh văn 9 chuyên C");

  // ---- Khoản đóng (id gốc, hỗn hợp backup + live, đã xác minh duy nhất) ----
  for (const p of payments) {
    const enrollmentId = resolveEnrollment(p.studentCode, p.className);
    const data = {
      enrollmentId,
      amount: p.amount,
      date: toDate(p.date)!,
      method: p.method,
      note: p.note || null,
    };
    await prisma.payment.upsert({
      where: { id: p.origId },
      update: data,
      create: { id: p.origId, ...data },
    });
  }
  await resetSequence(prisma, "payments");

  // ---- Điểm danh (unique enrollmentId + date) ----
  for (const a of attendance) {
    const enrollmentId = resolveEnrollment(a.studentCode, a.className);
    const date = toDate(a.date)!;
    await prisma.studentAttendance.upsert({
      where: { enrollmentId_date: { enrollmentId, date } },
      update: { status: a.status },
      create: { enrollmentId, date, status: a.status },
    });
  }

  // ---- Overrides (giữ id gốc 1,2,3,4,5,8,9,10,11,13,14,15) ----
  // classSessionId = slot id mới của lớp đó (mỗi lớp 1 slot); riêng id=2 giữ NULL.
  for (const o of overrides) {
    const cls = classByName.get(o.className);
    if (!cls) throw new Error(`seedRealData: override ${o.origId}: lớp không tồn tại: "${o.className}"`);
    const slot = cls.slots[0];
    if (!slot && o.origId !== 2) {
      throw new Error(`seedRealData: override ${o.origId}: lớp "${o.className}" không có slot`);
    }
    const data = {
      classSessionId: o.origId === 2 ? null : slot!.id,
      date: toDate(o.date)!,
      kind: o.kind,
      roomId: null as number | null,
      teacherId: null as number | null,
      note: o.note || null,
      applyToFollowingWeeks: false,
    };
    await prisma.sessionOverride.upsert({
      where: { id: o.origId },
      update: data,
      create: { id: o.origId, ...data },
    });
  }
  await resetSequence(prisma, "session_overrides");

  // ---- Tài khoản: chỉ admin + phannguyendangkhoa, mật khẩu mặc định mới ----
  // KHÔNG copy hash mật khẩu thật từ hệ gốc. Mật khẩu admin đã tạo ở phần
  // cấu trúc (seed.ts) thì giữ nguyên — không reset tại đây.
  const existingAdmin = await prisma.account.findUnique({ where: { username: "admin" } });
  if (!existingAdmin) {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Dt@ChangeMe2026!";
    const salt = crypto.randomBytes(16).toString("hex");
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
  const khoaStaff = await prisma.staff.findFirst({ where: { name: "Phan Nguyễn Đăng Khoa" } });
  if (!khoaStaff) throw new Error("seedRealData: không tìm thấy nhân sự Phan Nguyễn Đăng Khoa");
  const existingKhoa = await prisma.account.findUnique({ where: { username: "phannguyendangkhoa" } });
  if (!existingKhoa) {
    const khoaPassword = process.env.SEED_KHOA_PASSWORD ?? "Khoa@ChangeMe2026!";
    const salt = crypto.randomBytes(16).toString("hex");
    await prisma.account.create({
      data: {
        username: "phannguyendangkhoa",
        passwordSalt: salt,
        passwordHash: hashPassword(khoaPassword, salt),
        staffId: khoaStaff.id,
        permissions: KHOA_PERMISSIONS,
      },
    });
  } else if (existingKhoa.staffId !== khoaStaff.id) {
    await prisma.account.update({
      where: { id: existingKhoa.id },
      data: { staffId: khoaStaff.id, permissions: KHOA_PERMISSIONS },
    });
  }

  // ---- ASSERTIONS: đếm lại, lệch mốc nào thì throw ----
  const checks: { label: string; expected: number | string; actual: number | string }[] = [];
  const nStudents = await prisma.student.count();
  checks.push({ label: "students", expected: EXPECT.students, actual: nStudents });
  const nEnrollments = await prisma.enrollment.count();
  checks.push({ label: "enrollments", expected: EXPECT.enrollments, actual: nEnrollments });
  const nPayments = await prisma.payment.count();
  checks.push({ label: "payments", expected: EXPECT.payments, actual: nPayments });
  const sum = await prisma.payment.aggregate({ _sum: { amount: true } });
  checks.push({ label: "totalAmount", expected: EXPECT.totalAmount, actual: sum._sum.amount ?? 0 });
  const byMethod = await prisma.payment.groupBy({ by: ["method"], _sum: { amount: true } });
  for (const [method, expected] of Object.entries(EXPECT.byMethod)) {
    const row = byMethod.find((r) => r.method === method);
    checks.push({ label: `total ${method}`, expected, actual: row?._sum.amount ?? 0 });
  }
  const nAttendance = await prisma.studentAttendance.count();
  checks.push({ label: "attendance", expected: EXPECT.attendance, actual: nAttendance });
  const nOverrides = await prisma.sessionOverride.count();
  checks.push({ label: "overrides", expected: EXPECT.overrides, actual: nOverrides });
  const nHolidays = await prisma.holiday.count();
  checks.push({ label: "holidays", expected: EXPECT.holidays, actual: nHolidays });
  const nStaff = await prisma.staff.count();
  checks.push({ label: "staff", expected: EXPECT.staff, actual: nStaff });
  const nClasses = await prisma.class.count();
  checks.push({ label: "classes", expected: EXPECT.classes, actual: nClasses });

  let failed = false;
  for (const c of checks) {
    const ok = c.expected === c.actual;
    if (!ok) failed = true;
    console.log(`[seed-data] ${ok ? "PASS" : "FAIL"} ${c.label}: expected=${c.expected} actual=${c.actual}`);
  }
  // Học sinh id gốc 1–325 thiếu 213: max id phải là 325.
  const maxStudent = await prisma.student.aggregate({ _max: { id: true } });
  const maxOk = maxStudent._max.id === 325;
  if (!maxOk) failed = true;
  console.log(`[seed-data] ${maxOk ? "PASS" : "FAIL"} maxStudentId: expected=325 actual=${maxStudent._max.id}`);
  if (failed) {
    throw new Error("seedRealData: ASSERTION FAILED — số liệu sau seed lệch mốc dữ liệu thật (xem log FAIL ở trên)");
  }
  console.log("Seed dữ liệu thật xong: 324 HS, 378 ghi danh, 341 khoản (858.175.000đ), 3.105 điểm danh, 12 overrides.");
}
