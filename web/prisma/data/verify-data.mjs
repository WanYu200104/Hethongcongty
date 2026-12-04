// verify-data.mjs — kiểm tra toàn bộ dữ liệu thật (prisma/data/*.json)
// bằng Node thuần, KHÔNG cần Prisma/DB. Thoát 1 nếu bất kỳ mốc nào FAIL.
//
// Nguồn: database LIVE của hệ thống gốc (app.db), đọc lại 2026-12-04.
// Id LIVE (khác bản seed cũ lấy từ bản copy khác): HS 326-649,
// ghi danh 382-759, khoản đóng 338-680, điểm danh 9339-12453.
// Đã sửa theo quyết định dọn dữ liệu 2026-12-04: ghi danh 416 (Gia Bảo)
// endDate NULL + 10 dấu điểm danh mới (12444-12453); override 14 đã xóa.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const load = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n), "utf8"));

const students = load("data-students.json");
const payments = load("data-payments.json");
const attendance = load("data-attendance.json");
const overrides = load("data-overrides.json");
const master = load("data-master.json");

const results = [];
function check(label, expected, actual) {
  const ok = expected === actual;
  results.push({ label, expected, actual, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: expected=${expected} actual=${actual}`);
}

// ---- Counts ----
check("students", 324, students.length);
const enrollments = students.flatMap((s) => s.enrollments.map((e) => ({ code: s.code, ...e })));
check("enrollments", 378, enrollments.length);
check("payments", 341, payments.length);
check("attendance", 3115, attendance.length);
check("overrides", 11, overrides.length);
check("master classes", 18, master.classes.length);
check("expenses", 1, (master.expenses ?? []).length);
check("expense total", 28354000, (master.expenses ?? []).reduce((s, e) => s + e.amount, 0));
check("expense month", "2026-11", master.expenses?.[0]?.month);
check("expense name", "Chi phí chung tháng 11/2026", master.expenses?.[0]?.name);

// ---- Điều chỉnh nghiệm thu (A1) + chấm công nhân sự (A2) + ngân hàng Đăng Khoa (A3) ----
check("adjustments", 1, (master.adjustments ?? []).length);
check("adjustment total", 400000, (master.adjustments ?? []).reduce((s, a) => s + a.amount, 0));
check("adjustment month", "2026-11", master.adjustments?.[0]?.month);
check(
  "adjustment note",
  "Cộng thêm 1 phòng nhỏ 400 do chênh lệch hợp đồng",
  master.adjustments?.[0]?.note
);
check("staffAttendance", 1, (master.staffAttendance ?? []).length);
check("staffAttendance staffId=1 (Chí Trung)", 1, master.staffAttendance?.[0]?.staffId);
check("staffAttendance date 2026-11-01", "2026-11-01", master.staffAttendance?.[0]?.date);
check("staffAttendance status present", "present", master.staffAttendance?.[0]?.status);
const dangKhoa = (master.staff ?? []).find((s) => s.id === 8);
check("Đăng Khoa bankAccount", "1040357286", dangKhoa?.bankAccount);
check(
  "Đăng Khoa bankName",
  "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)",
  dangKhoa?.bankName
);
check("Đăng Khoa bankHolder", "PHAN NGUYEN DANG KHOA", dangKhoa?.bankHolder);

// ---- Tiền ----
const total = payments.reduce((s, p) => s + p.amount, 0);
check("totalAmount", 858175000, total);
const byMethod = {};
for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
check("total Chuyển khoản", 513950000, byMethod["Chuyển khoản"] ?? 0);
check("total Tiền mặt", 335225000, byMethod["Tiền mặt"] ?? 0);
check("total Thầy/Cô", 9000000, byMethod["Thầy/Cô"] ?? 0);
check("methods (chỉ 3 loại)", 3, Object.keys(byMethod).length);

// ---- Id / code duy nhất — id LIVE ----
check("student origId duy nhất", students.length, new Set(students.map((s) => s.origId)).size);
check("student code duy nhất", students.length, new Set(students.map((s) => s.code)).size);
check("payment origId duy nhất", payments.length, new Set(payments.map((p) => p.origId)).size);
check("attendance origId duy nhất", attendance.length, new Set(attendance.map((a) => a.origId)).size);
check("enrollment id duy nhất", enrollments.length, new Set(enrollments.map((e) => e.id)).size);
check("override origId duy nhất", overrides.length, new Set(overrides.map((o) => o.origId)).size);
const ids = students.map((s) => s.origId);
check("student id nhỏ nhất", 326, Math.min(...ids));
check("student id lớn nhất", 649, Math.max(...ids));
check(
  "student id liên tục 326-649 (không thiếu)",
  "326-649",
  `${Math.min(...ids)}-${Math.max(...ids)}${ids.length === 324 ? "" : " (thiếu)"}`
);
const enrIds = enrollments.map((e) => e.id);
check("enrollment id nhỏ nhất", 382, Math.min(...enrIds));
check("enrollment id lớn nhất", 759, Math.max(...enrIds));
const payIds = payments.map((p) => p.origId);
check("payment id nhỏ nhất", 338, Math.min(...payIds));
check("payment id lớn nhất", 680, Math.max(...payIds));
const attIds = attendance.map((a) => a.origId);
check("attendance id nhỏ nhất", 9339, Math.min(...attIds));
check("attendance id lớn nhất", 12453, Math.max(...attIds));

// ---- Mã HS tra cứu ----
check("HS-0281 = Võ Ngọc Huy", "Võ Ngọc Huy", students.find((s) => s.code === "HS-0281")?.name);
check("HS-0258 = Trần Thế Vinh", "Trần Thế Vinh", students.find((s) => s.code === "HS-0258")?.name);
const huyPay = payments.filter((p) => p.studentCode === "HS-0281");
check("Võ Ngọc Huy: 3 khoản", 3, huyPay.length);
check("Võ Ngọc Huy: tổng 6.600.000đ", 6600000, huyPay.reduce((s, p) => s + p.amount, 0));
check(
  "Võ Ngọc Huy: các ngày 21/06, 06/09, 20/11",
  "2026-06-21,2026-09-06,2026-11-20",
  huyPay.map((p) => p.date).sort().join(",")
);

// ---- Lớp ----
const classNames = new Set(master.classes.map((c) => c.name));
const badEnrollClass = enrollments.filter((e) => !classNames.has(e.className));
check("enrollment className thuộc 18 lớp", 0, badEnrollClass.length);
const badPayClass = payments.filter((p) => !classNames.has(p.className));
check("payment className thuộc 18 lớp", 0, badPayClass.length);
const badAttClass = attendance.filter((a) => !classNames.has(a.className));
check("attendance className thuộc 18 lớp", 0, badAttClass.length);
const badOvClass = overrides.filter((o) => !classNames.has(o.className));
check("override className thuộc 18 lớp", 0, badOvClass.length);

// ---- Enrollment (student, lớp) duy nhất + id khớp ----
const enrKeys = enrollments.map((e) => `${e.code}|${e.className}`);
check("enrollment (student, lớp) duy nhất", enrollments.length, new Set(enrKeys).size);
const enrById = new Map(enrollments.map((e) => [e.id, e]));
const enrSet = new Set(enrKeys);
const studentCodes = new Set(students.map((s) => s.code));
const unresolvablePay = payments.filter(
  (p) => !studentCodes.has(p.studentCode) || !enrSet.has(`${p.studentCode}|${p.className}`)
);
check("payment resolve được enrollment", 0, unresolvablePay.length);
const unresolvableAtt = attendance.filter(
  (a) => !studentCodes.has(a.studentCode) || !enrSet.has(`${a.studentCode}|${a.className}`)
);
check("attendance resolve được enrollment", 0, unresolvableAtt.length);
check(
  "payment enrollmentId khớp ghi danh",
  0,
  payments.filter((p) => !enrById.has(p.enrollmentId)).length
);
check(
  "attendance enrollmentId khớp ghi danh",
  0,
  attendance.filter((a) => !enrById.has(a.enrollmentId)).length
);
check(
  "payment enrollmentId khớp (HS, lớp)",
  0,
  payments.filter((p) => {
    const e = enrById.get(p.enrollmentId);
    return !e || e.code !== p.studentCode || e.className !== p.className;
  }).length
);
check(
  "attendance enrollmentId khớp (HS, lớp)",
  0,
  attendance.filter((a) => {
    const e = enrById.get(a.enrollmentId);
    return !e || e.code !== a.studentCode || e.className !== a.className;
  }).length
);

// ---- Attendance: không trùng (enrollment, date) ----
const attKeys = attendance.map((a) => `${a.studentCode}|${a.className}|${a.date}`);
check("attendance (enrollment, date) duy nhất", attendance.length, new Set(attKeys).size);
const attStatuses = new Set(attendance.map((a) => a.status));
check("attendance status chỉ present/unexcused", "present,unexcused", [...attStatuses].sort().join(","));

// ---- Kiểm tra riêng: Hoàng Mạc Nguyên / AV9C (LIVE: HS-0022) ----
const hmn = payments.filter((p) => p.studentCode === "HS-0022" && p.className === "Anh văn 9 chuyên C");
check("HMN AV9C: 5 khoản", 5, hmn.length);
check(
  "HMN AV9C: các ngày 16/06, 22/07, 26/08, 23/10, 30/10",
  "2026-06-16,2026-07-22,2026-08-26,2026-10-23,2026-10-30",
  hmn.map((p) => p.date).sort().join(",")
);
check("HMN AV9C: mỗi khoản 1.500.000đ", 7500000, hmn.reduce((s, p) => s + p.amount, 0));
const hmnStudent = students.find((s) => s.code === "HS-0022");
check("HS-0022 = Hoàng Mạc Nguyên", "Hoàng Mạc Nguyên", hmnStudent?.name);
check(
  "HMN có ghi danh AV9C",
  true,
  hmnStudent?.enrollments.some((e) => e.className === "Anh văn 9 chuyên C") ?? false
);

// ---- Gia Bảo (HS-0026): endDate sai 14/09 đã xóa + 10 dấu điểm danh mới ----
const giaBao = students.find((s) => s.code === "HS-0026");
const giaBaoAv9 = giaBao?.enrollments.find((e) => e.id === 416);
check("Gia Bảo ghi danh 416 endDate NULL (đã xóa ngày nghỉ sai)", null, giaBaoAv9 === undefined ? "missing" : giaBaoAv9.endDate);
check("Gia Bảo ghi danh 416 vẫn Đang học", "Đang học", giaBaoAv9?.status);
const giaBaoMarks = attendance.filter((a) => a.enrollmentId === 416);
check("Gia Bảo: 11 dấu điểm danh (1 cũ + 10 mới)", 11, giaBaoMarks.length);
check(
  "Gia Bảo: 10 dấu mới đúng ngày thứ Hai",
  "2026-09-21,2026-09-28,2026-10-05,2026-10-12,2026-10-19,2026-10-26,2026-11-02,2026-11-09,2026-11-16,2026-11-23",
  giaBaoMarks
    .map((a) => a.date)
    .filter((d) => d !== "2026-09-14")
    .sort()
    .join(",")
);
check(
  "Gia Bảo: 10 dấu mới id 12444-12453",
  "12444-12453",
  `${Math.min(...giaBaoMarks.filter((a) => a.origId >= 12444).map((a) => a.origId))}-${Math.max(...giaBaoMarks.filter((a) => a.origId >= 12444).map((a) => a.origId))}`
);

// ---- Trịnh Khiết Tường: end_date gốc là chuỗi 'Con GV' ----
const conGv = enrollments.filter((e) => e.endDate === "Con GV");
check("end_date 'Con GV' đúng 1 ghi danh", 1, conGv.length);
check(
  "ghi danh 'Con GV' là Trịnh Khiết Tường / AV8C",
  "Trịnh Khiết Tường|Anh văn 8 chuyên",
  conGv.map((e) => `${students.find((s) => s.code === e.code)?.name}|${e.className}`).join(",")
);

// ---- Overrides ----
const ov2 = overrides.find((o) => o.origId === 2);
check("override id=2 giữ classSessionId NULL", null, ov2 === undefined ? "missing" : ov2.origClassSessionId);
check(
  "override id giữ nguyên (không đánh lại 1–12; id 14 đã xóa vì sai)",
  "1,2,3,4,5,8,9,10,11,13,15",
  overrides.map((o) => o.origId).sort((a, b) => a - b).join(",")
);
check("override 14 (AV9 hủy 05/10, sai) đã xóa", undefined, overrides.find((o) => o.origId === 14));
check(
  "override teacher/room/price/time đều null (hệ gốc không có)",
  0,
  overrides.filter(
    (o) =>
      o.teacherId !== null || o.roomId !== null || o.roomPrice !== null || o.startTime !== null || o.endTime !== null
  ).length
);

// ---- Slot price: chỉ AV9A khác giá mặc định ----
const rooms = Object.fromEntries(master.rooms.map((r) => [r.name, r.defaultPrice]));
const diffs = master.classes.filter((c) => c.roomPrice !== rooms[c.room]);
check("slot khác giá mặc định: chỉ 1 (AV9A)", 1, diffs.length);
check("AV9A roomPrice = 800000", 800000, master.classes.find((c) => c.name === "Anh văn 9 chuyên A")?.roomPrice);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS${failed.length ? ` — ${failed.length} FAIL` : " — ALL PASS"}`);
process.exit(failed.length ? 1 : 0);
