// verify-data.mjs — kiểm tra toàn bộ dữ liệu thật (prisma/data/*.json)
// bằng Node thuần, KHÔNG cần Prisma/DB. Thoát 1 nếu bất kỳ mốc nào FAIL.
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
check("attendance", 3105, attendance.length);
check("overrides", 12, overrides.length);
check("master classes", 18, master.classes.length);

// ---- Tiền ----
const total = payments.reduce((s, p) => s + p.amount, 0);
check("totalAmount", 858175000, total);
const byMethod = {};
for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
check("total Chuyển khoản", 513950000, byMethod["Chuyển khoản"] ?? 0);
check("total Tiền mặt", 335225000, byMethod["Tiền mặt"] ?? 0);
check("total Thầy/Cô", 9000000, byMethod["Thầy/Cô"] ?? 0);
check("methods (chỉ 3 loại)", 3, Object.keys(byMethod).length);

// ---- Id / code duy nhất ----
check("student origId duy nhất", students.length, new Set(students.map((s) => s.origId)).size);
check("student code duy nhất", students.length, new Set(students.map((s) => s.code)).size);
check("payment origId duy nhất", payments.length, new Set(payments.map((p) => p.origId)).size);
check("override origId duy nhất", overrides.length, new Set(overrides.map((o) => o.origId)).size);
const ids = students.map((s) => s.origId);
check("student id nhỏ nhất", 1, Math.min(...ids));
check("student id lớn nhất", 325, Math.max(...ids));
check("student id thiếu duy nhất 213", "213", ids.filter((i) => i >= 1 && i <= 325).length === 324 && [213].filter((i) => !ids.includes(i)).join(","));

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

// ---- Enrollment (student, lớp) duy nhất ----
const enrKeys = enrollments.map((e) => `${e.code}|${e.className}`);
check("enrollment (student, lớp) duy nhất", enrollments.length, new Set(enrKeys).size);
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

// ---- Attendance: không trùng (enrollment, date) ----
const attKeys = attendance.map((a) => `${a.studentCode}|${a.className}|${a.date}`);
check("attendance (enrollment, date) duy nhất", attendance.length, new Set(attKeys).size);
const attStatuses = new Set(attendance.map((a) => a.status));
check("attendance status chỉ present/unexcused", "present,unexcused", [...attStatuses].sort().join(","));

// ---- Kiểm tra riêng: Hoàng Mạc Nguyên / AV9C ----
const hmn = payments.filter((p) => p.studentCode === "HS-0125" && p.className === "Anh văn 9 chuyên C");
check("HMN AV9C: 5 khoản", 5, hmn.length);
check(
  "HMN AV9C: các ngày 16/06, 22/07, 26/08, 23/10, 30/10",
  "2026-06-16,2026-07-22,2026-08-26,2026-10-23,2026-10-30",
  hmn.map((p) => p.date).sort().join(",")
);
check("HMN AV9C: mỗi khoản 1.500.000đ", 7500000, hmn.reduce((s, p) => s + p.amount, 0));
const hmnStudent = students.find((s) => s.code === "HS-0125");
check(
  "HMN có ghi danh AV9C",
  true,
  hmnStudent?.enrollments.some((e) => e.className === "Anh văn 9 chuyên C") ?? false
);

// ---- Overrides ----
const ov2 = overrides.find((o) => o.origId === 2);
check("override id=2 giữ classSessionId NULL", null, ov2 === undefined ? "missing" : ov2.origClassSessionId);
check(
  "override id giữ nguyên (không đánh lại 1–12)",
  "1,2,3,4,5,8,9,10,11,13,14,15",
  overrides.map((o) => o.origId).sort((a, b) => a - b).join(",")
);

// ---- Slot price: chỉ AV9A khác giá mặc định ----
const rooms = Object.fromEntries(master.rooms.map((r) => [r.name, r.defaultPrice]));
const diffs = master.classes.filter((c) => c.roomPrice !== rooms[c.room]);
check("slot khác giá mặc định: chỉ 1 (AV9A)", 1, diffs.length);
check("AV9A roomPrice = 800000", 800000, master.classes.find((c) => c.name === "Anh văn 9 chuyên A")?.roomPrice);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS${failed.length ? ` — ${failed.length} FAIL` : " — ALL PASS"}`);
process.exit(failed.length ? 1 : 0);
