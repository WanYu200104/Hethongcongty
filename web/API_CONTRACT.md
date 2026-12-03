# API contract — Hệ thống quản lý trung tâm đào tạo (Next.js rebuild)

Mọi worker (backend + frontend) tuân theo tài liệu này. Backend implement ĐÚNG các
route/shape dưới đây; frontend chỉ gọi các route này, không tự bịa endpoint.
Nếu backend buộc phải đổi contract, ghi vào `web/CONTRACT_CHANGES.md` và báo
coordinator; frontend giữ nguyên contract cho tới khi coordinator xác nhận.

## Quy ước chung

- Base: `/api/*`. JSON in/out. Mọi response: `{ ok: true, data }` hoặc
  `{ ok: false, error }` (error là chuỗi tiếng Việt).
- Ngày: ISO `YYYY-MM-DD`. Tháng: `YYYY-MM`. Tiền: số nguyên VNĐ.
- Auth: cookie httpOnly tên `session` chứa token. Mọi route trừ
  `POST /api/auth/login` đều yêu cầu session hợp lệ; server tự suy ra
  `accountId/staffId/permissions` từ token, KHÔNG tin giá trị client gửi.
- Quyền theo tab (permission keys): `classes`, `tuitionStats`, `attendance`,
  `acceptance`, `staff`, `staffAttendance`, `report`, `settlement`, `settings`,
  `accounts`. Admin có đủ 10 quyền. Tài khoản gắn nhân sự mà thiếu quyền
  `classes` thì phạm vi điểm danh chỉ gồm lớp của người đó (server tự tính từ
  `class_teachers` + slot teacher; không nhận `scopeStaffId` từ client).
- Mọi trang đều `export const dynamic = "force-dynamic"` (không gọi DB lúc build).
- Không hard-code: mọi thông số (học phí, VAT, lương, phí quản lý, ngưỡng hoàn
  phí) đọc từ bảng `settings` / `class_month_settings`.

## Auth

- `POST /api/auth/login` `{username, password}` →
  `{user:{id, username, staffId, permissions[]}}`, set cookie `session`.
  Sai: 401 "Tên đăng nhập hoặc mật khẩu không đúng".
- `POST /api/auth/logout` → xóa cookie.
- `GET /api/auth/me` → `{user}` hoặc 401.
- `POST /api/auth/change-password` `{currentPassword, newPassword}` — tài khoản
  gắn nhân sự (staffId != null) bị server TỪ CHỐI (chỉ admin tự đổi mật khẩu
  của mình); mật khẩu mới tối thiểu 8 ký tự.
- `POST /api/accounts/:id/reset-password` `{newPassword}` (admin, quyền accounts).

## Settings — GET /api/settings, PUT /api/settings

Settings là map key → string. Keys bắt buộc (seed đầy đủ):
`defaultTuition` (300000), `vatTeacher` (10), `vatRoom` (8), `vatB4` (10),
`officeRent` (12800000), `officeSessionRate` (400000), `taSalary` (375000),
`refundBeforeFirst` (100), `refundAfter12` (50), `refundAfter3Plus` (0),
`refundThreshold1` (0), `refundThreshold2` (2),
`mgmtFeeDefault` (10), `cycleDay` (25).
`PUT /api/settings` nhận `{settings: {key: value}}` (bulk) hoặc `{key, value}`.

## Rooms — GET /api/rooms, POST /api/rooms, PUT /api/rooms/:id, DELETE /api/rooms/:id

Room: `{id, name, gridLabel, defaultPrice}`. Seed: Hội trường (1100000, grid
"Hội trường"), Phòng 5 (600000, "P.40"), Phòng 6 (600000, "P.40"),
Phòng 4 (400000, "P.20"), Phòng 4 - VP (0, "Văn phòng").

## Holidays — GET /api/holidays, POST /api/holidays, DELETE /api/holidays/:id

`{id, date, name, classId|null}` (classId null = nghỉ toàn trung tâm).

## Classes

- `GET /api/classes` → `[{id, name, subject, grade, type: "Tự mở"|"Liên kết",
  defaultTuitionPerSession, slots:[{id, weekday(0=CN..6=T7), startTime, endTime,
  roomId, roomName}], teachers:[{staffId, staffName, role:"GV chính"|"GV phụ"|"Trợ giảng",
  salaryPerSession}], studentCount}]`.
- `POST /api/classes` (body như trên, không có id) → tạo lớp + slots + teachers.
- `GET /api/classes/:id?month=YYYY-MM` → chi tiết lớp: thông tin lớp, slots,
  teachers, `students: [{enrollmentId, studentId, code, name, school, phone,
  status, startDate, endDate, sessionsInMonth, pricePerSession, due, allocated,
  debt}]`, `sessions: [{date, weekday, startTime, endTime, roomName, isCancelled,
  isHoliday, isOnline}]`, `sessionsHeld, sessionsCancelled, tuitionGross, roomCost`.
- `PUT /api/classes/:id` — BẮT BUỘC giữ nguyên id slot: update slot theo id,
  chỉ insert slot mới / delete slot đã bỏ. Không xóa rồi tạo lại toàn bộ.
- `DELETE /api/classes/:id`.
- `GET /api/classes/:id/month-price?month=` → `{price|null}` (giá riêng của tháng).
- `POST /api/classes/:id/month-price` `{month, price|null}` — đặt/xóa giá tháng.
  Khi đổi `defaultTuitionPerSession` của lớp, server TỰ ghi giá cũ vào
  `class_month_settings` cho mọi tháng đã qua (khóa giá, chống hồi tố — lỗi C1).

## Students & enrollments

- `GET /api/students?q=&classId=&status=` → `[{id, code, name, school, phone,
  parentName, parentPhone, status, enrollments:[{id, classId, className}]}]`.
- `POST /api/students` `{name, code?, school, phone, parentName, parentPhone,
  address, status}` — code tự sinh `HS-0001`… nếu không đưa.
- `GET /api/students/:id` → hồ sơ đầy đủ: thông tin cá nhân, `enrollments[]`
  mỗi cái kèm `ledger` (xem dưới), `payments[]`, `refunds[]`, `transfers[]`,
  `attendance: [{date, className, status}]`.
- `PUT /api/students/:id` (full record), `DELETE /api/students/:id`.
- `POST /api/enrollments` `{studentId, classId, startDate, endDate?, status, note}`.
- `PUT /api/enrollments/:id` (full record: studentId, classId, id, startDate,
  endDate, status, note — thiếu field là bị blank, luôn gửi đủ).
- `DELETE /api/enrollments/:id`.

### Ledger (sổ học phí) — shape dùng chung

`MonthLedger = {month, sessions, pricePerSession, due, discount, allocated, debt}`.
`EnrollmentLedger = {enrollmentId, classId, className, status, startDate, endDate,
months: MonthLedger[], totalDue, totalPaid, totalDebt, surplus}`.

Quy tắc tính (bắt buộc, theo báo cáo kiểm tra 33 case):
- Buổi tính tiền của tháng = buổi trong tháng nằm trong [startDate, endDate/bảo
  lưu] của HS, trừ buổi trung tâm hủy (lễ/hủy). HS nghỉ có phép/không phép
  vẫn tính tiền. Chỉ tính từ startDate (A6). Bảo lưu dừng ở ngày bảo lưu;
  Đã nghỉ dừng ở ngày nghỉ; Bảo lưu mà không có ngày bảo lưu thì DỪNG tính
  từ tháng bắt đầu bảo lưu (không tính tiếp — lỗi E1).
- Ghi danh thiếu startDate: tính 0 buổi ở MỌI nơi (sổ, báo cáo, đối soát —
  thống nhất, lỗi E3/H2).
- Giá tháng = `class_month_settings` của (lớp, tháng) nếu có, else
  `defaultTuitionPerSession` của lớp. `settings.defaultTuition` chỉ dùng làm
  mặc định khi TẠO lớp mới (lỗi C3).
- Phân bổ FIFO: tiền đóng vào tháng nợ cũ nhất trước, dư chuyển tháng sau (F1).
- Học phí tháng = buổi tính tiền × giá tháng − giảm giá.

## Payments

- `GET /api/payments?month=&method=&classId=&q=` → `[{id, enrollmentId,
  studentName, className, amount, date, method, note}]`.
- `POST /api/payments` `{enrollmentId, amount, date, method, note}` —
  method chỉ 1 trong 3: `Tiền mặt`, `Chuyển khoản`, `Thầy/Cô` (không có "Đóng trễ").
- `POST /api/payments/bulk` `{lines: [{studentName, className, amount, method, note}]}`.
- `PUT /api/payments/:id` (full: id, amount, date, method, note),
  `DELETE /api/payments/:id`.
- `GET /api/payment-stats?month=YYYY-MM` → `{month, totalAmount, totalCount,
  byMethod: [{method, count, amount}], rows: [{studentId, code, studentName,
  className, due, paid, debt, methods...}]}` — MỘT trang duy nhất dùng payload này;
  frontend xuất CSV từ `rows` ở client.

## Refunds

- `GET /api/refunds/suggest?enrollmentId&month&sessionsUsed` →
  `{amount, percent, monthAllocated, monthDue, sessionsUsed, reason}`.
  Ngưỡng + phần trăm lấy từ settings (`refundThreshold1/2`, `refundBeforeFirst`,
  `refundAfter12`, `refundAfter3Plus`); câu reason sinh từ phần trăm thực tế
  (lỗi D4). `sessionsUsed` mặc định = số buổi ĐÃ DIỄN RA tới hôm nay (không đếm
  buổi tương lai — lỗi D4). Công thức: trước buổi đầu 100% tiền đã đóng của
  tháng; 1–2 buổi: 50% × (đã đóng − buổi đã dùng × giá); ≥3 buổi: theo setting.
- `POST /api/refunds` `{enrollmentId, month, amount, date, reason, sessionsUsed}`.
- `PUT /api/refunds/:id`, `DELETE /api/refunds/:id`, `GET /api/refunds?enrollmentId=`.

## Discounts

- `GET /api/discounts?enrollmentId=`, `POST /api/discounts`
  `{enrollmentId, kind: "percent"|"amount", value, reason, startMonth, endMonth}`,
  `PUT /api/discounts/:id`, `DELETE /api/discounts/:id`.

## Transfers (chuyển học phí)

- `POST /api/transfers` `{sourceEnrollmentId, amount, date, note,
  targetType: "class"|"student", targetClassId?, targetStudentId?,
  targetEnrollmentId?}`. Hạch toán: nguồn giảm tổng đã đóng và tăng còn nợ đúng
  số tiền; bên nhận tăng tổng đã đóng. Chuyển sang lớp khác: ghi danh cũ →
  "Chuyển lớp" + endDate, tạo ghi danh mới. Lớp nhận đắt hơn → thu thêm chênh
  lệch; rẻ hơn → không hoàn. Chỉ chuyển 1 lần: ghi danh đã chuyển đi/đã nhận
  thì khóa chuyển tiếp, bảo lưu, hoàn phí (server + UI).
- `PUT /api/transfers/:id` (sửa amount/receiver/date/note, tính lại 2 bên),
  `DELETE /api/transfers/:id` (hoàn tác 2 bên, khôi phục trạng thái nguồn;
  nếu bên nhận đã dùng một phần tiền thì trả về cảnh báo + số tiền đã dùng),
  `GET /api/transfers?enrollmentId=`.

## Attendance (điểm danh học sinh)

- `GET /api/attendance/board?date=YYYY-MM-DD&classId=` →
  `{date, daySessions: [{classId, className, startTime, endTime, isHoliday,
  isCancelled, done, markedCount, total}], students: [{enrollmentId, studentId,
  name, status}]}`. Chỉ liệt kê ghi danh "Đang học" trong khoảng ngày bắt đầu.
  Ngày lễ: `isHoliday=true`, không cho chấm. Buổi hủy: không hiện thẻ điểm danh.
- `POST /api/attendance` `{classId, date, marks: [{enrollmentId, status}]}`
  status ∈ `present|excused|unexcused|online`. Server KIỂM TRA: buổi tồn tại,
  không phải lễ, không bị hủy, ghi danh thuộc lớp, người gọi có quyền/phạm vi
  (lỗi A2/I1). Từ chối kèm lý do rõ ràng.
- `POST /api/attendance/one` `{enrollmentId, date, status}` (cùng kiểm tra).

## Room acceptance (nghiệm thu phòng)

- `GET /api/acceptance?month=YYYY-MM` → `{month, weeks: [{label, days:[{date,
  sessions:[{classSessionId, classId, className, teacherName, startTime, endTime,
  roomId, roomName, price, isCancelled, isOnline, isHoliday, officeCovered}]}]}],
  b1: {byTeacher: [{staffName, counts...}], totals}, b2: {byClass: [...]},
  b3: {weeks: [{label, byRoom: [{roomLabel, count, amount}]}]},
  b4: {totalCount, totalBeforeVat, vat, totalAfterVat, byRoom: [...]},
  b5: {prev: {count, beforeVat, afterVat, rows}, current: {...},
  office: {used, unused, amount}, totalBeforeVat, vat, totalAfterVat},
  orphans: [{overrideId, className, date, reason}]}`.
- Quy tắc: B1/B2/B3/B4 theo tháng dương lịch; B4 VAT = `vatB4` (10%).
  B5 theo chu kỳ 26 tháng trước → 25 tháng này, VAT = `vatRoom` (8%),
  2 mục "Tháng trước còn lại" + "Phát sinh trong tháng"; tiền văn phòng cố
  định `officeRent` (12.800.000đ/tháng dương lịch, không mang sang tháng sau).
  Chọn buổi Vp mỗi ngày: ưu tiên 1 lớp tự mở có buổi P.20 trong ngày; nếu
  không thì lớp P.20 ít HS nhất trong ngày (hòa: giờ sớm nhất). Buổi Vp trong
  phần "Tháng trước còn lại" của B5: tính 0đ tiền phòng và ghi chú đã tính
  trong tiền thuê văn phòng cố định của tháng trước (G2 — giữ nguyên quy tắc
  này, không tự ý thu thêm). Buổi hủy: hiện mờ + "Đã hủy", không tính tổng.
  Buổi online: tính ở B1 nhưng loại khỏi B4.
- `POST /api/acceptance/override` `{classSessionId, date, kind, roomId?,
  teacherId?, note?, applyToFollowingWeeks?}` kind ∈
  `cancel|online|room_change|substitute|extra|makeup`. Override BẮT BUỘC có
  `classSessionId` (không có thì mồ côi — lỗi B4). Tạo hủy/ngày lễ sau khi đã
  có dấu điểm danh thì cảnh báo (dấu đã chấm vẫn nằm trong bảng).
- `DELETE /api/acceptance/override/:id`.
- `POST /api/acceptance/copy-week` `{fromWeekStart, toWeekStart}`,
  `POST /api/acceptance/copy-cycle` `{fromMonth, toMonth}`.
- `POST /api/acceptance/room-change` `{classSessionId, date, roomId,
  applyToFollowingWeeks?, alsoChangeDefault?}` — modal ghi rõ phạm vi; nếu
  `alsoChangeDefault` thì đổi luôn phòng mặc định của lớp (update slot tại chỗ,
  GIỮ id slot — lỗi B2/B4).

## Settlement & report

- `GET /api/settlement?staffId&month=YYYY-MM` →
  `{staffId, staffName, month, rows: [{classId, className, type, sessions,
  tuitionGross, mgmtFee, roomCost, teacherSalary, taSalary, amountDue}],
  totals, previousBalance, finalDue}`.
  Công thức: `amountDue = tuitionGross − mgmtFee − roomCost − teacherSalary
  − taSalary`; `finalDue = previousBalance + amountDue`. Phí quản lý 10% hoặc
  12,5% theo `mgmtFeePercent` của GV (lấy từ staff). Tiền phòng đã gồm VAT
  `vatTeacher` (10%). Tính lương cho MỌI vai trò dạy (GV chính, GV phụ, lớp
  tự mở — lỗi H3): đối soát của cô Tâm (tự mở) phải có lương 2.000.000đ/buổi;
  lương GV phụ (Phi Lâm) phải nằm trong đối soát của chính người đó.
  `previousBalance` tháng sau = `finalDue` tháng trước.
- `GET /api/report?month=YYYY-MM` →
  `{month, grossRevenue, grossProfit, commonCosts, netProfit,
  selfOpened: {...}, linked: {...}, byTeacher: [...], byClass: [...],
  expenses: [{id, name, amount, note}]}`. Cơ sở tính: HỌC PHÍ PHẢI THU
  (ghi rõ trong UI: khác báo cáo Word vốn tính theo tiền đã thu thật — H4).
- `GET /api/expenses?month=`, `POST /api/expenses` `{month, name, amount, note}`,
  `PUT /api/expenses/:id`, `DELETE /api/expenses/:id`.

## Staff & staff attendance

- `GET /api/staff`, `POST /api/staff`, `GET /api/staff/:id`,
  `PUT /api/staff/:id` (full record — thiếu field là bị blank),
  `DELETE /api/staff/:id`. Staff:
  `{id, name, role: "Giáo viên"|"Trợ giảng"|..., subjects: [..], cccd, email,
  phone, bankAccount, bankName, bankHolder, startDate, status, salaryPerSession,
  mgmtFeePercent, note}`.
- `GET /api/staff-attendance?month=YYYY-MM` → bảng chấm công tháng duy nhất
  cho GV + trợ giảng: `{month, days: [YYYY-MM-DD...], rows: [{staffId, name,
  marks: {date: status}}]}`.
- `POST /api/staff-attendance` `{staffId, date, status}`.

## Accounts

- `GET /api/accounts`, `POST /api/accounts`
  `{username, password, staffId?, permissions: []}`,
  `PUT /api/accounts/:id`, `DELETE /api/accounts/:id`.
  `POST /api/accounts/:id/reset-password` `{newPassword}` (admin).
