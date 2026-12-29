-- Course engagements: terms notes, adjustment decisions, expert payout records. Additive only (new tables and guard triggers on tables created in 0048).
CREATE TABLE IF NOT EXISTS `engagement_terms_notes` (
	`engagement_id` text NOT NULL,
	`version` integer NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`engagement_id`, `version`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `engagement_adjustment_decisions` (
	`adjustment_id` integer PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`decided_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `engagement_payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`engagement_id` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`requested_by` text NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `engagement_payouts_eng` ON `engagement_payouts` (`engagement_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `course_engagements_faculty` ON `course_engagements` (`faculty_id`);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `engagement_terms_no_update` BEFORE UPDATE ON `engagement_terms` WHEN OLD.approval='approved' BEGIN SELECT RAISE(ABORT,'approved terms are immutable; create a new version'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `engagement_terms_no_delete` BEFORE DELETE ON `engagement_terms` WHEN OLD.approval='approved' BEGIN SELECT RAISE(ABORT,'approved terms are immutable; create a new version'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `engagement_adjustments_no_update` BEFORE UPDATE ON `engagement_adjustments` BEGIN SELECT RAISE(ABORT,'adjustments are append-only'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS `engagement_adjustments_no_delete` BEFORE DELETE ON `engagement_adjustments` BEGIN SELECT RAISE(ABORT,'adjustments are append-only'); END;
