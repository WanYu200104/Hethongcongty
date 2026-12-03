# Hệ thống quản lý trung tâm đào tạo — Công ty TNHH Đào tạo Đắc Thành

Bản rebuild standalone (Next.js + Prisma + PostgreSQL), chạy được trên Vercel,
Render và Railway. Dữ liệu và hệ thống lưu ở database PostgreSQL của bạn;
không ai cần truy cập tài khoản Muse của bạn để dùng hệ thống — người dùng
đăng nhập bằng tài khoản hệ thống (admin cấp).

## Tính năng

- **Đăng nhập + tài khoản**: session token (PBKDF2 100k vòng, cookie httpOnly),
  phân quyền theo tab phía server, admin tạo tài khoản gắn nhân sự, tài khoản
  phụ không tự đổi mật khẩu, admin reset mật khẩu.
- **Lớp học (18 lớp)**: nhiều giáo viên/lớp (GV chính/GV phụ/Trợ giảng, lương
  riêng từng người), phòng, thứ/giờ, sĩ số, Tự mở/Liên kết, học phí/buổi.
- **Hồ sơ học sinh**: mã HS tự sinh (HS-0001…), thông tin cá nhân, sổ học phí
  theo tháng (FIFO), lịch sử đóng tiền, Thu tiền / Giảm giá / Hoàn phí /
  Chuyển học phí (sửa/xóa được, chỉ chuyển 1 lần).
- **Thu tiền**: đúng 3 hình thức — Tiền mặt, Chuyển khoản, Thầy/Cô. Phân bổ
  FIFO (tháng nợ cũ nhất trước). Thêm hàng loạt. Hoàn phí 100%/50%/0%.
- **Thống kê học phí**: một trang duy nhất, filter nhiều hình thức, xuất CSV.
- **Điểm danh**: theo buổi trong ngày, chặn điểm danh ngày lễ/buổi hủy/không
  có buổi (kiểm tra phía server); chỉ tính từ ngày bắt đầu học của HS.
- **Nghiệm thu phòng B1–B5**: lưới tuần tự sinh; B4 tháng dương lịch (VAT 10%);
  B5 hóa đơn chu kỳ 26→25 (VAT 8%), tiền văn phòng cố định 12.800.000đ/tháng;
  quy tắc chọn buổi Vp (ưu tiên lớp tự mở → lớp P.20 ít HS nhất, hòa giờ sớm
  nhất); buổi hủy hiện mờ, không tính tổng; đổi phòng theo buổi/các tuần sau.
- **Đối soát giáo viên liên kết**: học phí gộp − phí quản lý (10% / 12,5%) −
  tiền phòng − lương GV − lương trợ giảng; số dư chuyển tháng sau. Lớp tự mở:
  trung tâm thu toàn bộ, trả lương GV.
- **Báo cáo tháng**: doanh thu/lợi nhuận gộp/chi phí chung/lợi nhuận thuần
  (cơ sở **học phí phải thu** — ghi rõ trong UI, khác báo cáo Word vốn tính
  theo tiền đã thu thật), xuất CSV.
- **Nhân sự + chấm công**: hồ sơ (CCCD, chuyển khoản, lương/buổi, phí quản lý),
  một bảng chấm công tháng duy nhất cho GV + trợ giảng.
- **Cài đặt**: mọi thông số cấu hình được (học phí, VAT, lương, phí quản lý,
  chính sách hoàn phí, tiền thuê văn phòng, ngày nghỉ chung, phòng). Khóa giá
  học phí theo tháng (đổi giá mặc định không tính lại tháng cũ).
- Giao diện tông **nâu ấm**, tối giản, responsive, dark mode (nâu đậm).

## Chạy local

```bash
cd web
cp .env.example .env        # sửa DATABASE_URL trỏ tới Postgres của bạn
npm install
npx prisma migrate deploy   # tạo 21 bảng
npm run prisma:seed          # seed cấu trúc (xem dưới)
npm run dev                  # http://localhost:3000
```

Seed tạo cấu trúc **và toàn bộ dữ liệu thật** (đọc ngày 2026-12-03 từ hệ
thống gốc, lưu ở `prisma/data/data-*.json`): tài khoản admin +
phannguyendangkhoa, 18 lớp + thời khóa biểu + phòng + giáo viên, 5 phòng,
14 settings, 11 nhân sự, 5 ngày nghỉ, và:

| Dữ liệu | Số lượng |
|---|---|
| Học sinh | 324 (id gốc 1–325, thiếu 213) |
| Ghi danh | 378 |
| Khoản đóng | 341 — tổng **858.175.000đ** (Chuyển khoản 513.950.000đ, Tiền mặt 335.225.000đ, Thầy/Cô 9.000.000đ) |
| Điểm danh | 3.105 dấu (present / unexcused) |
| Session overrides | 12 |
| Lớp / nhân sự / ngày nghỉ | 18 / 11 / 5 |

Seed lại: `npm run prisma:seed` (idempotent — chạy lại không trùng).
Cuối seed có assertions đếm lại từng mốc trên; lệch mốc nào seed dừng
và báo lỗi. Kiểm tra dữ liệu gốc không cần DB:
`node prisma/data/verify-data.mjs` (35 mốc, phải ALL PASS).

### Tài khoản mặc định

- **Tên đăng nhập:** `admin`
- **Mật khẩu:** giá trị `SEED_ADMIN_PASSWORD` trong `.env`
  (mặc định `Dt@ChangeMe2026!` nếu không đặt).
- **Đổi mật khẩu ngay sau lần đăng nhập đầu tiên** (mục Quản lý tài khoản →
  "Đổi mật khẩu của tôi").
- **Tên đăng nhập:** `phannguyendangkhoa` (trợ giảng Phan Nguyễn Đăng Khoa,
  quyền điểm danh + nghiệm thu phòng) — mật khẩu `SEED_KHOA_PASSWORD`
  (mặc định `Khoa@ChangeMe2026!` nếu không đặt), **cũng bắt buộc đổi sau
  lần đăng nhập đầu**.
- Hash mật khẩu thật của hệ gốc **không** được copy sang: cả 2 tài khoản
  trên đều tạo lại với mật khẩu mặc định mới. Mật khẩu admin gốc trong
  hệ Muse không bị đổi; không có dữ liệu nào ghi ngược lại hệ gốc.

## Deploy

### Vercel (khuyên dùng) + Neon/Supabase Postgres (free tier)

1. Tạo database Postgres free ở [Neon](https://neon.tech) hoặc
   [Supabase](https://supabase.com) (lấy connection string).
2. Import repo này lên Vercel, **Root Directory = `web`**.
3. Thêm biến môi trường: `DATABASE_URL` (connection string Postgres),
   `SEED_ADMIN_PASSWORD` (mật khẩu admin lần đầu).
4. Deploy. `vercel.json` đã cấu hình build chạy `prisma migrate deploy`
   trước khi build.
5. Seed lần đầu: `npx vercel env pull` rồi chạy `npm run prisma:seed`
   với `DATABASE_URL` trỏ tới database đã deploy (hoặc chạy seed trong
   Vercel CLI / serverless function một lần).

### Render (free tier)

1. Tạo **PostgreSQL** free trên Render (lấy `DATABASE_URL` nội bộ).
2. Tạo **Web Service** từ repo này, **Root Directory = `web`**,
   hoặc dùng `render.yaml` (Blueprint): Render tự tạo cả web + database,
   `DATABASE_URL` được nối tự động.
3. Build: `npm install && npx prisma generate && npx prisma migrate deploy && npm run build`; Start: `npm start`.
4. Seed lần đầu: vào Shell của service, chạy `npm run prisma:seed`
   (cần `DATABASE_URL` đã có trong môi trường).

### Railway

1. Tạo project từ repo này; thêm plugin **PostgreSQL** (Railway tự cấp
   `DATABASE_URL`).
2. `railway.json` đã cấu hình build (`prisma migrate deploy` + build) và
   start (`npm start`); healthcheck ở `/login`.
3. Seed lần đầu: `railway run npm run prisma:seed`.

### Docker

```bash
docker build -t dacthanh .
docker run -p 3000:3000 -e DATABASE_URL="postgresql://..." dacthanh
# Seed (chạy 1 lần): docker exec <container> npx prisma db seed
```

## Cấu trúc

```
web/
  prisma/
    schema.prisma            # 21 bảng (PostgreSQL)
    seed.ts                  # seed cấu trúc (idempotent)
    seed-data.ts             # seed dữ liệu thật (324 HS / 378 ghi danh /
                             #   341 khoản / 3.105 điểm danh / 12 overrides,
                             #   + tài khoản phannguyendangkhoa; có assertions)
    data/
      data-students.json     # 324 học sinh + 378 ghi danh
      data-payments.json     # 341 khoản đóng (858.175.000đ)
      data-attendance.json   # 3.105 dấu điểm danh
      data-overrides.json    # 12 overrides
      data-master.json       # 18 lớp + slot + giáo viên, 5 phòng,
                             #   settings, 11 nhân sự, 5 ngày nghỉ
      verify-data.mjs        # kiểm tra 35 mốc dữ liệu (không cần DB)
    migrations/0001_init/    # migration khởi tạo
    migrations/20261203150000_slot_price_nullable_override/
                             # ClassSlot.price + SessionOverride.classSessionId nullable
  src/
    app/
      login/                 # trang đăng nhập
      (app)/                 # các trang đã đăng nhập (sidebar 4 nhóm)
        classes/ students/ tuition/ attendance/ acceptance/
        settlement/ report/ staff/ staff-attendance/ settings/ accounts/
      api/                   # 42 route API (auth, classes, students,
                             # payments, refunds, transfers, attendance,
                             # acceptance, settlement, report, staff,
                             # settings, accounts, ...)
    lib/
      auth.ts                # PBKDF2 + session token + phân quyền
      ledger.ts              # sinh buổi, sổ học phí FIFO, gợi ý hoàn phí
      settlement.ts          # đối soát giáo viên
      acceptance.ts          # nghiệm thu phòng B1–B5
      settings.ts audit.ts constants.ts attendance.ts
  API_CONTRACT.md            # contract API (route/shape/quy tắc)
  vercel.json render.yaml railway.json Dockerfile .env.example
```

## Lưu ý kỹ thuật

- **Prisma engine**: `generator client` dùng `engineType = "binary"` (dùng
  `query-engine` thay vì `libquery-engine`) để build ổn định trên mọi nền
  tảng. Deploy chạy `prisma generate` bình thường (tải engine từ
  `binaries.prisma.sh`).
- **Tiền phòng trong đối soát** được tính từ giá phòng từng buổi (theo B1),
  **không trừ buổi Vp** — khớp cách tính của hệ thống gốc (đối soát = B1 ×
  1,1; Vp chỉ là cách phân bổ tiền văn phòng trong hóa đơn B5).
- **Báo cáo tháng** tính theo học phí **phải thu** (ghi rõ trong UI).
- **Dữ liệu thật đã có trong repo** (`prisma/data/data-*.json`, seed bằng
  `npm run prisma:seed`); mã HS dùng không gian mã backup (HS-0001…HS-0325,
  thiếu HS-0213) chứ không phải mã tự sinh của hệ mới.

## Trường hợp đặc biệt trong dữ liệu thật (giữ nguyên trạng, không tự sửa)

- **Trịnh Khiết Tường (HS-0036, Anh văn 8 chuyên):** end_date gốc trong
  Sheets là chuỗi `'Con GV'` (lỗi dữ liệu) — đã lưu endDate NULL và giữ
  nguyên ghi chú trong note của ghi danh.
- **Trịnh Quỳnh Chi (HS-0193, Toán 12):** trạng thái Bảo lưu nhưng không
  có ngày bảo lưu trong bất kỳ nguồn nào — endDate NULL (sổ học phí tính
  0 buổi mọi tháng theo đúng quy tắc E1).
- **Nguyễn Mạnh Huy (HS-0089):** 3 ghi danh (AV9C, Văn 9 (2), AV9B).
  **Châu Anh Khôi (HS-0053):** 4 ghi danh (Toán 9NC, Văn 9 (1), Văn 9 (2),
  AV9A). **Toán 12 có 30 học sinh** (không phải 28 như mốc cũ).
- **Override id=2 (AV12 hủy 30/08):** `classSessionId` NULL — dòng riêng,
  không gộp với id=1; schema đã cho phép NULL và nghiệm thu liệt kê nó
  là orphan. Các override khác giữ id gốc
  (1, 2, 3, 4, 5, 8, 9, 10, 11, 13, 14, 15 — không đánh lại 1–12).
- **Anh văn 9 chuyên A:** slot dùng Hội trường giá **800.000đ/buổi** thay
  vì giá mặc định 1.100.000đ — lưu ở `ClassSlot.price` (null = dùng
  `room.defaultPrice`); đây là slot duy nhất trong 18 lớp khác giá mặc
  định. Tiền phòng theo buổi tính bằng `slot.price ?? room.defaultPrice`
  (xem `src/lib/ledger.ts`).
- Tài khoản `phannguyendangkhoa` trong hệ gốc có quyền
  `studentAttendance`; hệ mới không có key này nên map sang
  `attendance` + `acceptance`.

## Lưu ý về migration mới (chưa chạy thử với DB sống)

Migration `20261203150000_slot_price_nullable_override` (thêm
`class_slots.price`, cho `session_overrides.classSessionId` thành NULL)
được viết tay và đối chiếu bằng `prisma migrate diff` giữa schema cũ →
schema mới (khớp đúng 2 câu ALTER), nhưng **chưa chạy thử với database
Postgres sống** (sandbox không có Postgres). Khi deploy: chạy
`npx prisma migrate deploy` rồi `npm run prisma:seed`; assertions cuối
seed sẽ kiểm chứng đủ các mốc dữ liệu thật, lệch mốc nào seed dừng lại.
Tương tự, `npm run build` đã chạy thành công trong sandbox nhưng seed
thật chưa từng chạy với DB sống — lần deploy đầu tiên là lần kiểm chứng
thật sự của seed.
