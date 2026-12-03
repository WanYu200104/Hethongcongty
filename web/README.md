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

Seed chỉ tạo cấu trúc, **không có học sinh/ghi danh/tiền thật**:
tài khoản admin, 18 lớp + thời khóa biểu + phòng + giáo viên, 5 phòng,
14 settings, 11 nhân sự, 5 ngày nghỉ mẫu. Học sinh và học phí nhập mới
trong hệ thống.

### Tài khoản mặc định

- **Tên đăng nhập:** `admin`
- **Mật khẩu:** giá trị `SEED_ADMIN_PASSWORD` trong `.env`
  (mặc định `Dt@ChangeMe2026!` nếu không đặt).
- **Đổi mật khẩu ngay sau lần đăng nhập đầu tiên** (mục Quản lý tài khoản →
  "Đổi mật khẩu của tôi").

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
    migrations/0001_init/    # migration khởi tạo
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
- Không có dữ liệu học sinh/tiền thật trong repo — chỉ seed cấu trúc.
