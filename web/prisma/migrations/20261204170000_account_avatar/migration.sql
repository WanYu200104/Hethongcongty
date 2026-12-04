-- Ảnh đại diện tài khoản: lưu data URL (JPEG đã nén ≤256px, ≤200KB)
-- trực tiếp trong DB vì Render Free có filesystem tạm thời (file upload
-- sẽ mất khi redeploy). Nullable: tài khoản chưa đặt ảnh thì NULL và
-- giao diện hiển thị chữ cái đầu của tên đăng nhập.
ALTER TABLE "accounts" ADD COLUMN "avatar" TEXT;
