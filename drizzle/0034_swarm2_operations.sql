CREATE TABLE IF NOT EXISTS `course_waitlist` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text DEFAULT '' NOT NULL,
	`email` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`student_user_id` text,
	`status` text DEFAULT 'waiting' NOT NULL,
	`created_at` text NOT NULL,
	`notified_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `course_waitlist_slug_batch_email` ON `course_waitlist` (`slug`,`batch`,`email`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `batch_lifecycle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`action` text NOT NULL,
	`reason` text NOT NULL,
	`previous_schedule` text DEFAULT '' NOT NULL,
	`new_schedule` text DEFAULT '' NOT NULL,
	`affected_count` integer DEFAULT 0 NOT NULL,
	`message_body` text NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `batch_lifecycle_events_batch` ON `batch_lifecycle_events` (`slug`,`batch`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bulk_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`audience` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`recipient_count` integer DEFAULT 0 NOT NULL,
	`delivered_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bulk_message_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` text NOT NULL,
	`recipient_email` text NOT NULL,
	`student_user_id` text,
	`status` text NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `bulk_messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bulk_message_deliveries_message_status` ON `bulk_message_deliveries` (`message_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `meeting_link_history` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`old_url` text NOT NULL,
	`new_url` text NOT NULL,
	`changed_by` text NOT NULL,
	`changed_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `meeting_link_history_day` ON `meeting_link_history` (`slug`,`batch`,`day`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `marks_disputes` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`question_index` integer,
	`student_note` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`resolution_note` text DEFAULT '' NOT NULL,
	`resolved_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `marks_disputes_batch_status` ON `marks_disputes` (`slug`,`batch`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `assessment_question_adjustments` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`question_index` integer NOT NULL,
	`action` text NOT NULL,
	`previous_answer` text,
	`new_answer` text,
	`reason` text NOT NULL,
	`affected_attempts` integer DEFAULT 0 NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `assessment_question_adjustments_day` ON `assessment_question_adjustments` (`slug`,`batch`,`day`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `makeup_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`kind` text NOT NULL,
	`day` integer,
	`reason` text NOT NULL,
	`requested_until` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`decision_note` text DEFAULT '' NOT NULL,
	`decided_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `makeup_requests_application_status` ON `makeup_requests` (`application_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `proctoring_flag_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`day` integer NOT NULL,
	`flag_summary` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`student_reply` text DEFAULT '' NOT NULL,
	`reviewer_note` text DEFAULT '' NOT NULL,
	`reviewed_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `proctoring_flag_reviews_batch_status` ON `proctoring_flag_reviews` (`slug`,`batch`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`rating` integer NOT NULL,
	`pace_rating` integer DEFAULT 0 NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `course_feedback_application_id_unique` ON `course_feedback` (`application_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `course_feedback_batch` ON `course_feedback` (`slug`,`batch`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `certificate_lifecycle` (
	`certificate_id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`replaced_by_certificate_id` text,
	`replaces_certificate_id` text,
	`reason` text DEFAULT '' NOT NULL,
	`actor` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `certificate_lifecycle_application` ON `certificate_lifecycle` (`application_id`,`updated_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `device_check_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`student_user_id` text NOT NULL,
	`application_id` text,
	`camera_ok` integer DEFAULT 0 NOT NULL,
	`mic_ok` integer DEFAULT 0 NOT NULL,
	`fullscreen_ok` integer DEFAULT 0 NOT NULL,
	`network_ok` integer DEFAULT 0 NOT NULL,
	`checked_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `device_check_logs_student` ON `device_check_logs` (`student_user_id`,`checked_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `support_thread_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`ticket_id` text NOT NULL,
	`sender_role` text NOT NULL,
	`sender_id` text NOT NULL,
	`is_internal` integer DEFAULT 0 NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `applicant_support`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `support_thread_messages_ticket` ON `support_thread_messages` (`ticket_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `support_ticket_sla` (
	`ticket_id` text PRIMARY KEY NOT NULL,
	`first_reply_due_at` text NOT NULL,
	`first_replied_at` text,
	`escalated` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `applicant_support`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `student_data_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`student_user_id` text NOT NULL,
	`email` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`has_paid_or_certified` integer DEFAULT 0 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`resolution_note` text DEFAULT '' NOT NULL,
	`reviewed_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `student_data_requests_student_status` ON `student_data_requests` (`student_user_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `daily_reconciliation_reports` (
	`report_date` text PRIMARY KEY NOT NULL,
	`captured_count` integer DEFAULT 0 NOT NULL,
	`captured_paise` integer DEFAULT 0 NOT NULL,
	`offline_count` integer DEFAULT 0 NOT NULL,
	`offline_paise` integer DEFAULT 0 NOT NULL,
	`refund_count` integer DEFAULT 0 NOT NULL,
	`refund_paise` integer DEFAULT 0 NOT NULL,
	`mismatch_count` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`generated_by` text NOT NULL,
	`generated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `faculty_payout_statements` (
	`id` text PRIMARY KEY NOT NULL,
	`faculty_id` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`gross_paise` integer NOT NULL,
	`tds_bps` integer DEFAULT 1000 NOT NULL,
	`tds_paise` integer NOT NULL,
	`net_paise` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`issued_by` text NOT NULL,
	`issued_at` text NOT NULL,
	FOREIGN KEY (`faculty_id`) REFERENCES `faculty_profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `faculty_payout_statements_faculty` ON `faculty_payout_statements` (`faculty_id`,`issued_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `batch_completion_checklists` (
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`items_json` text DEFAULT '{}' NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`slug`, `batch`)
);
