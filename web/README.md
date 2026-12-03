# Hệ thống Quản lý Trung tâm Đào tạo — Ứng dụng Web

> Ứng dụng web quản lý trung tâm đào tạo: lớp học, học sinh, học phí, điểm danh, nghiệm thu phòng, đối soát giáo viên, báo cáo, nhân sự và cài đặt — trên một nền tảng duy nhất.

[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

🌐 **Live:** https://hethongcongty.onrender.com

## Tổng quan

Ứng dụng quản lý vận hành của **Công ty TNHH Đào tạo Đắc Thành**, thay thế quy trình quản lý bằng Google Sheets. Hệ thống là một ứng dụng full-stack duy nhất: giao diện Next.js, API routes và cơ sở dữ liệu PostgreSQL, với mọi nghiệp vụ tính toán tập trung ở lớp logic dùng chung để đảm bảo số liệu nhất quán trên mọi màn hình.

Đối tượng sử dụng: quản lý, nhân viên hành chính – kế toán, giáo viên và trợ giảng — đăng nhập bằng tài khoản hệ thống do quản trị viên cấp.

## Tính năng

### Xác thực & phân quyền

- Đăng nhập bằng session token (PBKDF2, cookie httpOnly), phân quyền theo tab xử lý phía server.
- Quản trị viên tạo tài khoản gắn với nhân sự; tài khoản phụ không tự đổi mật khẩu, quản trị viên đặt lại mật khẩu.

### Lớp học

- Quản lý lớp theo môn và khối; mỗi lớp có thể có nhiều giáo viên (giáo viên chính, giáo viên phụ, trợ giảng) với mức lương riêng từng người.
- Phòng học, thứ và giờ học, sĩ số, loại hình tự mở / liên kết, học phí theo buổi.
- Học phí tháng có thể khóa giá riêng từng tháng.

### Hồ sơ học sinh

- Mã học sinh tự sinh, thông tin cá nhân, sổ học phí theo tháng, lịch sử đóng tiền và tình trạng học phí.
- Thu tiền, giảm giá, hoàn phí và chuyển học phí (sửa và xóa được; mỗi ghi danh chỉ chuyển một lần).

### Thu học phí

- Ba hình thức đóng: tiền mặt, chuyển khoản, qua thầy/cô.
- Phân bổ theo nguyên tắc tháng nợ cũ nhất trước; hỗ trợ đóng nhiều tháng trong một lần và thu hàng loạt.
- Hoàn phí theo chính sách dựa trên số buổi đã học.

### Thống kê học phí

- Một trang duy nhất, tự cập nhật mỗi khi có khoản thu mới; lọc theo lớp, hình thức và trạng thái; xuất CSV.

### Điểm danh

- Điểm danh theo buổi trong ngày; chặn điểm danh vào ngày lễ, buổi đã hủy hoặc ngày không có buổi học (kiểm tra phía server).
- Chỉ tính điểm danh từ ngày học sinh bắt đầu học.

### Nghiệm thu phòng

- Lưới nghiệm thu tự sinh theo lịch học và phòng của từng lớp.
- Bảng tổng hợp theo tháng dương lịch và hóa đơn theo chu kỳ; tiền văn phòng cố định theo tháng; quy tắc chọn buổi tính vào tiền văn phòng.
- Buổi hủy hiển thị mờ và không tính vào tổng; hỗ trợ đổi phòng theo buổi hoặc các tuần sau.

### Đối soát giáo viên liên kết

- Học phí gộp trừ phí quản lý, tiền phòng, lương giáo viên và lương trợ giảng; số dư chuyển sang tháng sau.
- Lớp tự mở: trung tâm thu toàn bộ học phí và trả lương giáo viên.

### Báo cáo tháng

- Doanh thu, lợi nhuận gộp, chi phí chung và lợi nhuận thuần — tính theo học phí phải thu, ghi rõ cơ sở tính trong giao diện; xuất CSV.

### Nhân sự & chấm công

- Hồ sơ nhân sự (thông tin cá nhân, tài khoản ngân hàng, lương theo buổi, phí quản lý).
- Một bảng chấm công tháng duy nhất cho giáo viên và trợ giảng.

### Cài đặt

- Mọi thông số đều cấu hình được: học phí, thuế, lương, phí quản lý, chính sách hoàn phí, tiền thuê văn phòng, ngày nghỉ chung, phòng học.
- Khóa giá học phí theo tháng: đổi giá mặc định không tính lại các tháng cũ.

## Công nghệ

| Hạng mục | Công nghệ |
| --- | --- |
| Framework | Next.js 14 (App Router), React 18 |
| Ngôn ngữ | TypeScript 5 |
| Giao diện | Tailwind CSS 3, font Be Vietnam Pro |
| Cơ sở dữ liệu | PostgreSQL |
| ORM | Prisma 5 |
| Xác thực | Session token (PBKDF2, cookie httpOnly) |
| Kiểm thử build | `tsc --noEmit`, `next build` |

## Kiến trúc

- **App Router:** các trang trong `src/app/(app)/`, trang đăng nhập riêng tại `src/app/login/`; API routes trong `src/app/api/`.
- **Lớp logic nghiệp vụ (`src/lib/`):** `ledger.ts` (sinh buổi học, sổ học phí, phân bổ FIFO, gợi ý hoàn phí), `settlement.ts` (đối soát giáo viên), `acceptance.ts` (nghiệm thu phòng), `attendance.ts`, `settings.ts`, `auth.ts` (xác thực và phân quyền), `audit.ts` (nhật ký thay đổi).
- **Dữ liệu:** Prisma schema định nghĩa toàn bộ mô hình — tài khoản, phiên đăng nhập, nhân sự, phòng, lớp, ca học, giáo viên của lớp, giá tháng của lớp, học sinh, ghi danh, khoản đóng, hoàn phí, giảm giá, chuyển học phí, điểm danh, ghi đè buổi học, ngày nghỉ, chấm công nhân sự, chi phí, cài đặt và nhật ký kiểm toán.
- **Giao diện:** tông nâu ấm, tối giản, responsive, chế độ sáng/tối; sidebar 4 nhóm, bảng dữ liệu với bộ lọc, sắp xếp và phân trang.

## Cài đặt & chạy local

### Yêu cầu

- Node.js (khuyên dùng bản LTS mới) và npm.
- Một database PostgreSQL đang chạy (local, Neon, Supabase hoặc tương đương).

### Các bước

```bash
cd web
cp .env.example .env        # điền DATABASE_URL trỏ tới PostgreSQL
npm install
npx prisma migrate deploy   # tạo bảng
npm run prisma:seed         # seed dữ liệu ban đầu (chạy một lần)
npm run dev                 # http://localhost:3000
```

### Biến môi trường

| Biến | Mô tả |
| --- | --- |
| `DATABASE_URL` | Connection string PostgreSQL (kèm `sslmode=require` nếu dùng database cloud) |
| `SEED_ADMIN_PASSWORD` | Mật khẩu tài khoản `admin` lần đầu (chỉ dùng khi seed) |
| `SEED_KHOA_PASSWORD` | Mật khẩu tài khoản trợ giảng lần đầu (chỉ dùng khi seed) |

Đổi cả hai mật khẩu ngay sau lần đăng nhập đầu tiên (mục Quản lý tài khoản → "Đổi mật khẩu của tôi"). Mật khẩu thật của hệ thống gốc không được copy sang; hai tài khoản seed đều dùng mật khẩu mới.

### Scripts

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy dev server |
| `npm run build` | `prisma generate` rồi `next build` |
| `npm start` | Chạy production server |
| `npm run lint` | Kiểm tra lint |
| `npm run prisma:seed` | Seed dữ liệu ban đầu (idempotent — chạy lại không trùng) |
| `npm run prisma:deploy` | Áp dụng migrations (`prisma migrate deploy`) |

## Triển khai

### Render + Neon (đang dùng)

1. Tạo database PostgreSQL trên [Neon](https://neon.tech) (gói Free, miễn phí dài hạn), lấy connection string.
2. Tạo Web Service trên [Render](https://render.com) từ repo này, **Root Directory = `web`**.
3. Build: `npm install --include=dev && npx prisma generate && npx prisma migrate deploy && npm run build`; Start: `npm start`.
4. Đặt biến môi trường: `DATABASE_URL`, `SEED_ADMIN_PASSWORD`, `SEED_KHOA_PASSWORD`, `NODE_ENV=production`.
5. Seed lần đầu: thêm tạm `npm run prisma:seed` vào build command cho một lần deploy (Render Shell không có trên gói free), rồi gỡ ra và deploy lại.

Lưu ý: gói free của Render ngủ sau một lúc không có request; lần mở đầu sau khi ngủ có thể mất khoảng một phút.

### Vercel + Neon/Supabase

1. Tạo database PostgreSQL free ở [Neon](https://neon.tech) hoặc [Supabase](https://supabase.com).
2. Import repo lên Vercel, **Root Directory = `web`**.
3. Thêm biến môi trường: `DATABASE_URL`, `SEED_ADMIN_PASSWORD`.
4. Deploy. `vercel.json` đã cấu hình build chạy `prisma migrate deploy` trước khi build.
5. Seed lần đầu: chạy `npm run prisma:seed` với `DATABASE_URL` trỏ tới database đã deploy.

### Railway

1. Tạo project từ repo này; thêm plugin PostgreSQL (Railway tự cấp `DATABASE_URL`).
2. `railway.json` đã cấu hình build (`prisma migrate deploy` + build) và start (`npm start`); healthcheck ở `/login`.
3. Seed lần đầu: `railway run npm run prisma:seed`.

### Docker

```bash
docker build -t dacthanh .
docker run -p 3000:3000 -e DATABASE_URL="postgresql://..." dacthanh
# Seed (chạy một lần): docker exec <container> npx prisma db seed
```

## Cấu trúc thư mục

```
web/
├── prisma/
│   ├── schema.prisma       # Mô hình dữ liệu
│   ├── migrations/         # Migrations
│   ├── seed.ts             # Seed dữ liệu ban đầu
│   └── seed-data.ts        # Seed dữ liệu vận hành
├── src/
│   ├── app/
│   │   ├── login/          # Trang đăng nhập
│   │   ├── (app)/          # Các trang sau đăng nhập (sidebar 4 nhóm)
│   │   │   ├── classes/ students/ tuition/ attendance/ acceptance/
│   │   │   ├── settlement/ report/ staff/ staff-attendance/
│   │   │   └── settings/ accounts/
│   │   └── api/            # API routes
│   ├── components/         # Component dùng chung (sidebar, header, UI)
│   └── lib/                # Logic nghiệp vụ và tiện ích
├── API_CONTRACT.md         # Contract API (route, shape, quy tắc)
├── vercel.json render.yaml railway.json Dockerfile .env.example
└── README.md               # Tài liệu này
```

## Quy tắc nghiệp vụ (tóm tắt)

- **Buổi học tính phí:** buổi học nằm trong thời gian ghi danh của học sinh (từ ngày bắt đầu đến ngày nghỉ/bảo lưu), trừ buổi trung tâm hủy; học sinh nghỉ (có phép hay không) vẫn tính phí.
- **Phân bổ học phí:** tiền đóng được phân bổ cho tháng nợ cũ nhất trước; tiền đóng trễ chỉ ghi nhận ở tháng nhập tiền, các tháng sau ghi đúng hình thức thực tế.
- **Hoàn phí:** theo chính sách dựa trên số buổi đã học trong tháng; tháng chưa bắt đầu được hoàn toàn bộ.
- **Bảo lưu:** doanh thu chỉ ghi nhận đến thời điểm bảo lưu.
- **Chuyển học phí:** chuyển đi giảm tổng đã đóng và tăng còn nợ của nguồn, bên nhận tăng tổng đã đóng; chỉ chuyển một lần, sau đó khóa chuyển tiếp, bảo lưu và hoàn phí.
- **Nghiệm thu phòng:** bảng tổng hợp theo tháng dương lịch; hóa đơn theo chu kỳ tháng; mỗi ngày một buổi phòng nhỏ được tính vào tiền văn phòng theo quy tắc ưu tiên.
- **Đối soát:** lớp liên kết trừ phí quản lý, tiền phòng và lương; lớp tự mở trung tâm thu toàn bộ và trả lương.
- **Cài đặt:** mọi tỷ lệ, đơn giá, lịch học và chính sách đều cấu hình được và có hiệu lực theo thời gian.
