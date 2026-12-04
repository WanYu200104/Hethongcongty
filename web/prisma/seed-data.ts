// Seed dữ liệu thật — học sinh / ghi danh / khoản đóng / điểm danh / overrides
// + chi phí chung + 2 tài khoản (admin + phannguyendangkhoa).
//
// Nguồn: prisma/data/data-*.json, trích lại ngày 2026-12-04 từ DATABASE LIVE
// của hệ thống gốc (app.db tại workspace/ts-spaces/he-thong-quan-ly-trung-tam-dao-tao/app.db).
// Id LIVE (KHÁC bản seed cũ lấy từ bản copy khác): HS 326–649 (mã HS-0001..HS-0325),
// ghi danh 382–759, khoản đóng 338–680, điểm danh 9339–12453.
// KHÔNG copy hash mật khẩu thật: cả 2 tài khoản được tạo lại với mật khẩu
// mặc định (xem dưới), bắt buộc đổi sau lần đăng nhập đầu.
//
// DỮ LIỆU ĐÃ SỬA SO VỚI LIVE (theo quyết định dọn dữ liệu 2026-12-04):
// - Ghi danh 416 (Hoàng Trần Gia Bảo, Anh văn 9): endDate 2026-09-14 trong
//   live là LỖI (Sheets không có ngày nghỉ, điểm danh đủ 11 buổi thứ Hai) ->
//   endDate NULL, và thêm 10 dấu điểm danh (id 12444–12453).
// - Override 14 (Anh văn 9 hủy 05/10/2026) là SAI: Sheets tính 4 buổi tháng 10
//   cho Anh văn 9 và 5/5 học sinh có mặt 05/10 -> đã xóa khỏi seed.
//   Sau 2 sửa này: điểm danh 3.115 (thay 3.105), overrides 11 (thay 12).
//
// SEED LẠI (re-seed): hàm này XÓA toàn bộ dữ liệu thật cũ rồi seed lại từ đầu,
// vì id/mã HS mới khác hẳn bản cũ (giữ cả hai bộ sẽ trùng người).
// AN TOÀN: trước khi xóa, seed kiểm tra dữ liệu hiện tại phải đúng một trong
// 3 trạng thái — trống / đúng bản seed cũ (HS 1–325, 0 chi phí, 0 điều chỉnh,
// 0 chấm công) / đúng bản seed mới (HS 326–649, 1 chi phí 28.354.000đ,
// 1 điều chỉnh nghiệm thu 400.000đ, 1 chấm công nhân sự) — bản mới chấp nhận
// cả 2 dạng: dạng đã deploy (3.105 điểm danh, 12 overrides) và dạng đã sửa
// (3.115 điểm danh, 11 overrides). Nếu lệch (vd user đã nhập thêm HS/khoản
// đóng/chi phí), seed DỪNG LẠI, không xóa gì.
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

function isDateStr(v: string | null | undefined): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function toDate(iso: string | null | undefined): Date | null {
  if (!isDateStr(iso)) return null;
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
  note: string | null;
  enrollments: {
    id: number;
    classId: number;
    className: string;
    startDate: string | null;
    endDate: string | null;
    status: string;
    note: string | null;
    reservedFrom: string | null;
  }[];
};

type PaymentJson = {
  origId: number;
  enrollmentId: number;
  studentCode: string;
  className: string;
  amount: number;
  date: string;
  method: string;
  note: string | null;
  invoiceIssued: number;
};

type AttendanceJson = {
  origId: number;
  enrollmentId: number;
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
  teacherId: number | null;
  roomId: number | null;
  roomPrice: number | null;
  startTime: string | null;
  endTime: string | null;
  note: string | null;
  source: string | null;
};

type ExpenseJson = {
  id: number;
  month: string;
  amount: number;
  name: string;
  note: string | null;
};

type AdjustmentJson = {
  id: number;
  month: string;
  amount: number;
  note: string | null;
};

type StaffAttendanceJson = {
  id: number;
  staffId: number;
  date: string;
  status: string;
};

// Mốc kiểm chứng (đã xác minh từ file JSON + database live, 2026-12-04;
// điểm danh/overrides đã sửa theo quyết định dọn dữ liệu 2026-12-04).
const EXPECT = {
  students: 324,
  enrollments: 378,
  payments: 341,
  totalAmount: 858175000,
  byMethod: { "Chuyển khoản": 513950000, "Tiền mặt": 335225000, "Thầy/Cô": 9000000 } as Record<string, number>,
  attendance: 3115,
  overrides: 11,
  holidays: 5,
  staff: 11,
  classes: 18,
  expenses: 1,
  expenseTotal: 28354000,
  adjustments: 1,
  adjustmentTotal: 400000,
  staffAttendance: 1,
  maxStudentId: 649,
  maxEnrollmentId: 759,
  maxPaymentId: 680,
  maxAttendanceId: 12453,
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

type ExistingProfile = "empty" | "old-seed" | "new-seed" | "unknown";

/**
 * Nhận diện dữ liệu thật hiện có trong DB, TRƯỚC KHI xóa (xem header file).
 * - empty: chưa có dữ liệu thật nào (DB mới).
 * - old-seed: đúng bản seed cũ (HS id 1–325, 0 chi phí, 0 điều chỉnh, 0 chấm công).
 * - new-seed: đúng bản seed mới này (HS id 326–649, 1 chi phí 28.354.000đ,
 *   1 điều chỉnh nghiệm thu 400.000đ, 1 dòng chấm công nhân sự).
 * - unknown: lệch bất kỳ mốc nào (vd user đã nhập thêm) -> KHÔNG được xóa.
 */
async function detectExistingProfile(prisma: PrismaClient): Promise<{ profile: ExistingProfile; detail: string }> {
  const [nStudents, nEnrollments, nPayments, nAttendance, nOverrides, nExpenses, nAdjustments, nStaffAtt] = await Promise.all([
    prisma.student.count(),
    prisma.enrollment.count(),
    prisma.payment.count(),
    prisma.studentAttendance.count(),
    prisma.sessionOverride.count(),
    prisma.expense.count(),
    prisma.acceptanceAdjustment.count(),
    prisma.staffAttendance.count(),
  ]);
  const paySum = await prisma.payment.aggregate({ _sum: { amount: true } });
  const expSum = await prisma.expense.aggregate({ _sum: { amount: true } });
  const adjSum = await prisma.acceptanceAdjustment.aggregate({ _sum: { amount: true } });
  const maxStudent = (await prisma.student.aggregate({ _max: { id: true } }))._max.id ?? 0;
  const maxEnr = (await prisma.enrollment.aggregate({ _max: { id: true } }))._max.id ?? 0;
  const maxPay = (await prisma.payment.aggregate({ _max: { id: true } }))._max.id ?? 0;
  const maxAtt = (await prisma.studentAttendance.aggregate({ _max: { id: true } }))._max.id ?? 0;
  const detail =
    `students=${nStudents} (maxId=${maxStudent}) enrollments=${nEnrollments} (maxId=${maxEnr}) ` +
    `payments=${nPayments} (maxId=${maxPay}, total=${paySum._sum.amount ?? 0}) ` +
    `attendance=${nAttendance} (maxId=${maxAtt}) overrides=${nOverrides} ` +
    `expenses=${nExpenses} (total=${expSum._sum.amount ?? 0}) ` +
    `adjustments=${nAdjustments} (total=${adjSum._sum.amount ?? 0}) staffAttendance=${nStaffAtt}`;
  const coreOk =
    nStudents === 324 && nEnrollments === 378 && nPayments === 341 &&
    (paySum._sum.amount ?? 0) === 858175000;
  if (nStudents === 0 && nEnrollments === 0 && nPayments === 0 && nAttendance === 0 && nOverrides === 0 && nExpenses === 0 && nAdjustments === 0 && nStaffAtt === 0) {
    return { profile: "empty", detail };
  }
  if (coreOk && nExpenses === 0 && maxStudent === 325 && nAdjustments === 0 && nStaffAtt === 0 && nAttendance === 3105 && nOverrides === 12) return { profile: "old-seed", detail };
  // Bản seed mới: chấp nhận cả dạng đã deploy (3.105 điểm danh, 12 overrides,
  // maxAtt 12443) và dạng đã sửa dọn dữ liệu (3.115 điểm danh, 11 overrides,
  // maxAtt 12453) — cả hai đều được xóa + seed lại như nhau.
  if (
    coreOk && nExpenses === 1 && (expSum._sum.amount ?? 0) === 28354000 &&
    maxStudent === 649 && maxEnr === 759 && maxPay === 680 &&
    nAdjustments === 1 && (adjSum._sum.amount ?? 0) === 400000 && nStaffAtt === 1 &&
    ((nAttendance === 3105 && nOverrides === 12 && maxAtt === 12443) ||
      (nAttendance === 3115 && nOverrides === 11 && maxAtt === 12453))
  ) {
    return { profile: "new-seed", detail };
  }
  return { profile: "unknown", detail };
}

export async function seedRealData(prisma: PrismaClient): Promise<void> {
  const students = loadJson<StudentJson[]>("data-students.json");
  const payments = loadJson<PaymentJson[]>("data-payments.json");
  const attendance = loadJson<AttendanceJson[]>("data-attendance.json");
  const overrides = loadJson<OverrideJson[]>("data-overrides.json");
  const master = loadJson<{ expenses?: ExpenseJson[]; adjustments?: AdjustmentJson[]; staffAttendance?: StaffAttendanceJson[] }>("data-master.json");

  // ---- GIỮ AN TOÀN: chỉ xóa + seed lại khi dữ liệu hiện tại khớp 1 trong
  // 3 trạng thái đã biết (trống / bản seed cũ / bản seed mới). Lệch -> dừng.
  const existing = await detectExistingProfile(prisma);
  console.log(`[seed-data] dữ liệu hiện có: ${existing.profile} (${existing.detail})`);
  if (existing.profile === "unknown") {
    throw new Error(
      `seedRealData: DỪNG LẠI — dữ liệu thật hiện có không khớp bản seed cũ hay mới ` +
      `(${existing.detail}). Có thể user đã nhập thêm dữ liệu; KHÔNG xóa gì. ` +
      `Kiểm tra lại rồi mới seed lại.`
    );
  }

  // ---- Xóa dữ liệu thật cũ (đúng thứ tự khóa ngoại), giữ nguyên cấu trúc
  // (lớp/phòng/nhân sự/ngày lễ/cài đặt/tài khoản) và dữ liệu hệ thống khác
  // (sessions, audit_log, teacher_transfers).
  if (existing.profile !== "empty") {
    console.log("[seed-data] xóa dữ liệu thật cũ để seed lại theo id/mã HS live...");
    await prisma.payment.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.discount.deleteMany();
    await prisma.tuitionTransfer.deleteMany();
    await prisma.studentAttendance.deleteMany();
    await prisma.enrollment.deleteMany();
    await prisma.student.deleteMany();
    await prisma.sessionOverride.deleteMany();
    await prisma.expense.deleteMany();
    await prisma.acceptanceAdjustment.deleteMany();
    await prisma.staffAttendance.deleteMany();
  }

  // ---- Lớp (đã seed ở phần cấu trúc) ----
  const classes = await prisma.class.findMany({ include: { slots: true } });
  const classByName = new Map(classes.map((c) => [c.name, c]));
  for (const s of students) {
    for (const e of s.enrollments) {
      if (!classByName.has(e.className)) {
        throw new Error(`seedRealData: lớp không tồn tại: "${e.className}" (học sinh ${s.code})`);
      }
      if (e.classId !== classByName.get(e.className)!.id) {
        throw new Error(`seedRealData: ghi danh ${e.id}: classId ${e.classId} không khớp lớp "${e.className}"`);
      }
    }
  }

  // ---- Học sinh (id LIVE 326–649, liên tục, không thiếu) ----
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

  // ---- Ghi danh (id LIVE 382–759, ghi rõ id thay vì để tự sinh) ----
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
      // end_date gốc có thể là chuỗi không phải ngày (Trịnh Khiết Tường:
      // 'Con GV') -> endDate NULL + ghi chú, giữ đúng cách xử lý của bản cũ.
      let endDate = toDate(e.endDate);
      let note = e.note || "";
      if (e.endDate && !endDate) {
        const suffix = `end_date gốc là chuỗi '${e.endDate}' (lỗi Sheets)`;
        if (!note.includes(suffix)) note = note ? `${note}; ${suffix}` : suffix;
        endDate = null;
      }
      const data = {
        studentId,
        classId: cls.id,
        startDate: toDate(e.startDate),
        endDate,
        status: e.status,
        note: note || null,
      };
      await prisma.enrollment.upsert({
        where: { id: e.id },
        update: data,
        create: { id: e.id, ...data },
      });
      enrollmentByKey.set(key, e.id);
    }
  }
  await resetSequence(prisma, "enrollments");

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

  // ---- KIỂM TRA RIÊNG: 5 khoản AV9C của Hoàng Mạc Nguyên (HS-0022 LIVE) ----
  // 1,5tr các ngày 16/06, 22/07, 26/08, 23/10, 30/10 phải gắn vào ghi danh
  // AV9C của HS-0022. Không gắn được thì dừng, không bỏ qua.
  const hmnAv9c = payments.filter((p) => p.studentCode === "HS-0022" && p.className === "Anh văn 9 chuyên C");
  if (hmnAv9c.length !== 5) {
    throw new Error(`seedRealData: Hoàng Mạc Nguyên / AV9C phải có đúng 5 khoản, thấy ${hmnAv9c.length}`);
  }
  resolveEnrollment("HS-0022", "Anh văn 9 chuyên C");

  // ---- Khoản đóng (id LIVE 338–680, enrollmentId LIVE ghi rõ trong data) ----
  for (const p of payments) {
    const enrollmentId = resolveEnrollment(p.studentCode, p.className);
    if (p.enrollmentId !== enrollmentId) {
      throw new Error(
        `seedRealData: khoản ${p.origId}: enrollmentId ${p.enrollmentId} không khớp (${p.studentCode}, ${p.className}) -> ${enrollmentId}`
      );
    }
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

  // ---- Điểm danh (id 9339–12453: LIVE 9339–12443 + 10 dấu mới của Gia Bảo 12444–12453, ghi rõ id thay vì để tự sinh) ----
  for (const a of attendance) {
    const enrollmentId = resolveEnrollment(a.studentCode, a.className);
    if (a.enrollmentId !== enrollmentId) {
      throw new Error(
        `seedRealData: điểm danh ${a.origId}: enrollmentId ${a.enrollmentId} không khớp (${a.studentCode}, ${a.className}) -> ${enrollmentId}`
      );
    }
    const date = toDate(a.date)!;
    await prisma.studentAttendance.upsert({
      where: { id: a.origId },
      update: { enrollmentId, date, status: a.status },
      create: { id: a.origId, enrollmentId, date, status: a.status },
    });
  }
  await resetSequence(prisma, "student_attendance");

  // ---- Overrides (giữ id gốc 1,2,3,4,5,8,9,10,11,13,14,15) ----
  // classSessionId = slot id mới của lớp đó (mỗi lớp 1 slot); riêng id=2 giữ NULL.
  // Hệ gốc không có teacher/room/price/time cho override (đều null) nên giữ null.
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

  // ---- Chi phí chung (hệ gốc: 1 khoản T11/2026, 28.354.000đ) ----
  for (const ex of master.expenses ?? []) {
    const data = {
      month: ex.month,
      name: ex.name,
      amount: ex.amount,
      note: ex.note || null,
    };
    await prisma.expense.upsert({
      where: { id: ex.id },
      update: data,
      create: { id: ex.id, ...data },
    });
  }
  await resetSequence(prisma, "expenses");

  // ---- Điều chỉnh nghiệm thu phòng (hệ gốc: 1 khoản T11/2026, 400.000đ,
  // "Cộng thêm 1 phòng nhỏ 400 do chênh lệch hợp đồng") — chỉ lưu dữ liệu
  // như hệ gốc; KHÔNG cộng vào bất kỳ tổng nào (chỉ đạo 25/11: B5 không có
  // mục cộng phòng nhỏ chênh lệch hợp đồng; đã bỏ khỏi B5 ở commit 93db63a5).
  for (const adj of master.adjustments ?? []) {
    const data = {
      month: adj.month,
      amount: adj.amount,
      note: adj.note || null,
    };
    await prisma.acceptanceAdjustment.upsert({
      where: { id: adj.id },
      update: data,
      create: { id: adj.id, ...data },
    });
  }
  await resetSequence(prisma, "acceptance_adjustments");

  // ---- Chấm công nhân sự (hệ gốc: 1 dòng, Chí Trung 01/11/2026 present) ----
  for (const sa of master.staffAttendance ?? []) {
    const data = {
      staffId: sa.staffId,
      date: toDate(sa.date)!,
      status: sa.status,
    };
    await prisma.staffAttendance.upsert({
      where: { id: sa.id },
      update: data,
      create: { id: sa.id, ...data },
    });
  }
  await resetSequence(prisma, "staff_attendance");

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
  const nExpenses = await prisma.expense.count();
  checks.push({ label: "expenses", expected: EXPECT.expenses, actual: nExpenses });
  const expSum = await prisma.expense.aggregate({ _sum: { amount: true } });
  checks.push({ label: "expenseTotal", expected: EXPECT.expenseTotal, actual: expSum._sum.amount ?? 0 });
  const nAdjustments = await prisma.acceptanceAdjustment.count();
  checks.push({ label: "adjustments", expected: EXPECT.adjustments, actual: nAdjustments });
  const adjSum = await prisma.acceptanceAdjustment.aggregate({ _sum: { amount: true } });
  checks.push({ label: "adjustmentTotal", expected: EXPECT.adjustmentTotal, actual: adjSum._sum.amount ?? 0 });
  const nStaffAtt = await prisma.staffAttendance.count();
  checks.push({ label: "staffAttendance", expected: EXPECT.staffAttendance, actual: nStaffAtt });
  const maxStudent = await prisma.student.aggregate({ _max: { id: true } });
  checks.push({ label: "maxStudentId", expected: EXPECT.maxStudentId, actual: maxStudent._max.id ?? 0 });
  const maxEnr = await prisma.enrollment.aggregate({ _max: { id: true } });
  checks.push({ label: "maxEnrollmentId", expected: EXPECT.maxEnrollmentId, actual: maxEnr._max.id ?? 0 });
  const maxPay = await prisma.payment.aggregate({ _max: { id: true } });
  checks.push({ label: "maxPaymentId", expected: EXPECT.maxPaymentId, actual: maxPay._max.id ?? 0 });
  const maxAtt = await prisma.studentAttendance.aggregate({ _max: { id: true } });
  checks.push({ label: "maxAttendanceId", expected: EXPECT.maxAttendanceId, actual: maxAtt._max.id ?? 0 });
  const huy = await prisma.student.findUnique({ where: { code: "HS-0281" } });
  checks.push({ label: "HS-0281 = Võ Ngọc Huy", expected: "Võ Ngọc Huy", actual: huy?.name ?? "(không có)" });
  const vinh = await prisma.student.findUnique({ where: { code: "HS-0258" } });
  checks.push({ label: "HS-0258 = Trần Thế Vinh", expected: "Trần Thế Vinh", actual: vinh?.name ?? "(không có)" });
  const hmn = await prisma.student.findUnique({ where: { code: "HS-0022" } });
  checks.push({ label: "HS-0022 = Hoàng Mạc Nguyên", expected: "Hoàng Mạc Nguyên", actual: hmn?.name ?? "(không có)" });

  let failed = false;
  for (const c of checks) {
    const ok = c.expected === c.actual;
    if (!ok) failed = true;
    console.log(`[seed-data] ${ok ? "PASS" : "FAIL"} ${c.label}: expected=${c.expected} actual=${c.actual}`);
  }
  if (failed) {
    throw new Error("seedRealData: ASSERTION FAILED — số liệu sau seed lệch mốc dữ liệu thật (xem log FAIL ở trên)");
  }
  console.log("Seed dữ liệu thật xong: 324 HS (id 326-649), 378 ghi danh, 341 khoản (858.175.000đ), 3.115 điểm danh, 11 overrides, 1 chi phí 28.354.000đ, 1 điều chỉnh nghiệm thu 400.000đ, 1 chấm công nhân sự.");
}
