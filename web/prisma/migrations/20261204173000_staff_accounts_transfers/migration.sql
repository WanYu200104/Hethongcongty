-- Khớp hệ gốc: trạng thái tài khoản (active), ghi chú phòng, ghi chú chấm công
-- nhân sự, và bảng khoản đối soát nộp/hoàn tiền của giáo viên (teacher_transfers).
ALTER TABLE "accounts" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "rooms" ADD COLUMN "note" TEXT NOT NULL DEFAULT '';
ALTER TABLE "staff_attendance" ADD COLUMN "note" TEXT NOT NULL DEFAULT '';

CREATE TABLE "teacher_transfers" (
    "id" SERIAL NOT NULL,
    "staffId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "teacher_transfers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "teacher_transfers_staffId_idx" ON "teacher_transfers"("staffId");

ALTER TABLE "teacher_transfers" ADD CONSTRAINT "teacher_transfers_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
