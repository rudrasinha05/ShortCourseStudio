-- Performance and scale (area P). ADDITIVE ONLY: indexes, created with IF NOT EXISTS. No table, column or row is changed.
-- Each index answers a query that scanned the whole table at ~100,000 students (see docs/audit/performance.md).
-- Matching by contact identity (admin student directory, student history, deletion, duplicate review). The expression is exactly lower(trim(email)).
CREATE INDEX IF NOT EXISTS `applications_email_norm` ON `applications` (lower(trim(`email`)),`created_at`,`id`);
--> statement-breakpoint
-- Newest-first application lists and "since a date" windows (admin Applications, overview charts, reconciliation, exports).
CREATE INDEX IF NOT EXISTS `applications_created` ON `applications` (`created_at`,`id`);
--> statement-breakpoint
-- Payment ledger, oversight revenue and exception lists filter on payment_state and sort newest first.
CREATE INDEX IF NOT EXISTS `applications_payment_created` ON `applications` (`payment_state`,`created_at`);
--> statement-breakpoint
-- Student data export looks up applications a person submitted for someone else.
CREATE INDEX IF NOT EXISTS `applications_submitted_by` ON `applications` (`submitted_by_user_id`);
--> statement-breakpoint
-- Registered-accounts list and sign-up charts sort by created_at.
CREATE INDEX IF NOT EXISTS `student_accounts_created` ON `student_accounts` (`created_at`,`id`);
--> statement-breakpoint
-- Change history for one application or student (target = application id) and the newest-first history page.
CREATE INDEX IF NOT EXISTS `admin_audit_target` ON `admin_audit` (`target`,`id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `admin_audit_created` ON `admin_audit` (`created_at`);
--> statement-breakpoint
-- Support queues show open requests first.
CREATE INDEX IF NOT EXISTS `applicant_support_status_created` ON `applicant_support` (`status`,`created_at`);
--> statement-breakpoint
-- Refund queues and "refunded this month" totals.
CREATE INDEX IF NOT EXISTS `payment_refunds_status_updated` ON `payment_refunds` (`status`,`updated_at`);
--> statement-breakpoint
-- Proctoring flag list and overview counts read attempts that were flagged.
CREATE INDEX IF NOT EXISTS `assessment_attempts_flagged` ON `assessment_attempts` (`submitted_at`) WHERE `violations`>0 OR `status` IN ('terminated','expired');
