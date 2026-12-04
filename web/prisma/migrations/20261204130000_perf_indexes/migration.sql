-- Perf indexes (Phase 1): composite/single-column indexes for the hot read
-- paths (ledger per enrollment, acceptance sessions, payment stats, class
-- lists). No data or shape change; CREATE INDEX ... IF NOT EXISTS so the
-- migration is safe to re-run.
CREATE INDEX IF NOT EXISTS "class_slots_classId_idx" ON "class_slots"("classId");
CREATE INDEX IF NOT EXISTS "class_teachers_staffId_idx" ON "class_teachers"("staffId");
CREATE INDEX IF NOT EXISTS "enrollments_classId_status_idx" ON "enrollments"("classId", "status");
CREATE INDEX IF NOT EXISTS "enrollments_studentId_idx" ON "enrollments"("studentId");
CREATE INDEX IF NOT EXISTS "payments_enrollmentId_date_idx" ON "payments"("enrollmentId", "date");
CREATE INDEX IF NOT EXISTS "payments_date_idx" ON "payments"("date");
CREATE INDEX IF NOT EXISTS "refunds_enrollmentId_idx" ON "refunds"("enrollmentId");
CREATE INDEX IF NOT EXISTS "discounts_enrollmentId_idx" ON "discounts"("enrollmentId");
CREATE INDEX IF NOT EXISTS "tuition_transfers_sourceEnrollmentId_idx" ON "tuition_transfers"("sourceEnrollmentId");
CREATE INDEX IF NOT EXISTS "tuition_transfers_targetEnrollmentId_idx" ON "tuition_transfers"("targetEnrollmentId");
CREATE INDEX IF NOT EXISTS "session_overrides_classSessionId_date_idx" ON "session_overrides"("classSessionId", "date");
CREATE INDEX IF NOT EXISTS "session_overrides_date_idx" ON "session_overrides"("date");
CREATE INDEX IF NOT EXISTS "expenses_month_idx" ON "expenses"("month");
