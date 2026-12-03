# Hệ thống Quản lý Trung tâm Đào tạo

> Nền tảng quản lý vận hành toàn diện cho trung tâm đào tạo — lớp học, học sinh, học phí, điểm danh, nghiệm thu phòng, đối soát giáo viên và báo cáo — trong một hệ thống duy nhất, thay thế quản lý bằng bảng tính rời rạc.

[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

🌐 **Live:** https://hethongcongty.onrender.com

## Giới thiệu

Hệ thống quản lý trung tâm đào tạo của **Công ty TNHH Đào tạo Đắc Thành**, được xây dựng để thay thế việc quản lý bằng Google Sheets. Mọi dữ liệu vận hành — lịch học, điểm danh, khoản thu, nghiệm thu phòng, đối soát — đều chảy về một nguồn duy nhất, và mọi con số đều được tính ra từ nguồn đó thay vì nhập tay rời rạc ở nhiều nơi.

Hệ thống phục vụ đội ngũ nội bộ: quản lý, nhân viên hành chính – kế toán, giáo viên và trợ giảng.

## Tính năng

### Lớp học & học sinh

- Quản lý lớp học theo môn và khối; mỗi lớp có thể có nhiều giáo viên với vai trò và mức lương riêng (giáo viên chính, giáo viên phụ, trợ giảng).
- Hồ sơ học sinh đầy đủ: thông tin cá nhân, sổ học phí theo tháng, lịch sử đóng tiền và tình trạng học phí.
- Học phí tháng tự tính từ lịch học và buổi học thực tế; hỗ trợ chuyển lớp, chuyển quyền học, bảo lưu và hoàn phí theo chính sách.

### Thu học phí

- Thu tiền, giảm giá, hoàn phí và chuyển học phí — có thể sửa và xóa, với nhật ký thay đổi đầy đủ.
- Phân bổ tiền đóng theo nguyên tắc tháng nợ cũ nhất trước; hỗ trợ đóng nhiều tháng trong một lần và đóng hàng loạt.
- Ba hình thức đóng: tiền mặt, chuyển khoản, qua thầy/cô.

### Thống kê & báo cáo

- Trang thống kê học phí duy nhất, cập nhật theo thời gian thực mỗi khi có khoản thu mới; lọc theo lớp, hình thức và trạng thái; xuất CSV.
- Báo cáo tháng: doanh thu, lợi nhuận gộp, chi phí chung và lợi nhuận thuần, tính theo học phí phải thu.

### Điểm danh

- Điểm danh theo buổi trong ngày; hệ thống chặn điểm danh vào ngày lễ, buổi đã hủy hoặc ngày không có buổi học.
- Chỉ tính điểm danh từ ngày học sinh bắt đầu học.

### Nghiệm thu phòng

- Lưới nghiệm thu tự sinh theo lịch học và phòng của từng lớp, gồm các bảng tổng hợp theo tháng và hóa đơn theo chu kỳ.
- Buổi học đã hủy hiển thị mờ và không tính vào tổng; hỗ trợ đổi phòng theo buổi hoặc theo tuần.

### Đối soát giáo viên

- Đối soát lớp liên kết: học phí gộp trừ phí quản lý, tiền phòng, lương giáo viên và trợ giảng; số dư chuyển sang tháng sau.
- Lớp tự mở: trung tâm thu toàn bộ học phí và trả lương giáo viên.

### Nhân sự & chấm công

- Hồ sơ nhân sự đầy đủ; một bảng chấm công tháng duy nhất cho giáo viên và trợ giảng.

### Cài đặt

- Mọi thông số — học phí, thuế, lương, phí quản lý, chính sách hoàn phí, tiền thuê văn phòng, ngày nghỉ, phòng học — đều cấu hình được trong mục Cài đặt, có hiệu lực theo thời gian và không hard-code.
- Khóa giá học phí theo tháng: đổi giá mặc định không tính lại các tháng cũ.

## Công nghệ

| Hạng mục | Công nghệ |
| --- | --- |
| Framework | Next.js (App Router), React |
| Ngôn ngữ | TypeScript |
| Giao diện | Tailwind CSS |
| Cơ sở dữ liệu | PostgreSQL |
| ORM | Prisma |
| Xác thực | Session token (PBKDF2), phân quyền theo tab phía server |
| Triển khai | Render + Neon (PostgreSQL); hỗ trợ Vercel, Railway, Docker |

## Bắt đầu nhanh

```bash
cd web
cp .env.example .env        # điền DATABASE_URL trỏ tới PostgreSQL
npm install
npx prisma migrate deploy
npm run prisma:seed
npm run dev                 # http://localhost:3000
```

Hướng dẫn chi tiết (biến môi trường, seed dữ liệu, triển khai từng nền tảng) xem trong [`web/README.md`](web/README.md).

## Cấu trúc repo

```
.
├── web/                 # Ứng dụng Next.js (toàn bộ hệ thống)
│   ├── prisma/          # Schema, migrations và seed
│   ├── src/app/         # Routes (App Router) và API
│   ├── src/components/  # Component dùng chung
│   └── src/lib/         # Logic nghiệp vụ (sổ học phí, đối soát, nghiệm thu…)
├── docs/                # Tài liệu thiết kế hệ thống
└── data/                # Dữ liệu nguồn phục vụ đối chiếu và seed
```

## Nguyên tắc thiết kế

- **Một nguồn dữ liệu duy nhất:** mọi con số đều tính ra từ lịch học, điểm danh và khoản thu.
- **Mọi thông số đều cấu hình được:** không hard-code giá, tỷ lệ hay chính sách trong code.
- **Mọi thay đổi đều có nhật ký:** ai sửa, sửa gì, lúc nào.
- **Giao diện tối giản, tông nâu ấm**, rõ ràng trên cả chế độ sáng và tối.
