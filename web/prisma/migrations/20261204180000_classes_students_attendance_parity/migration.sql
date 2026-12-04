-- Parity with the original system (classes / students / attendance):
-- columns the original schema has but the new schema lacked, plus the
-- unmatched-payments table shown on the class list. All additive/nullable
-- (or defaulted) — no existing data changes.
ALTER TABLE "classes" ADD COLUMN "startDate" TIMESTAMP(3);
ALTER TABLE "classes" ADD COLUMN "endDate" TIMESTAMP(3);
ALTER TABLE "classes" ADD COLUMN "note" TEXT;
ALTER TABLE "class_slots" ADD COLUMN "teacherId" INTEGER;
ALTER TABLE "enrollments" ADD COLUMN "reservedFrom" TIMESTAMP(3);
ALTER TABLE "students" ADD COLUMN "note" TEXT;
ALTER TABLE "payments" ADD COLUMN "invoiceIssued" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "unmatched_payments" (
    "id" SERIAL PRIMARY KEY,
    "studentName" TEXT NOT NULL DEFAULT '',
    "className" TEXT NOT NULL DEFAULT '',
    "date" TIMESTAMP(3) NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "method" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "resolved" BOOLEAN NOT NULL DEFAULT false
);
