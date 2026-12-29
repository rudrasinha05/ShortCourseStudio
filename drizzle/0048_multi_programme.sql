-- Multi-programme upgrade. Additive only: new tables, no ALTER/DROP/DELETE on existing data.
CREATE TABLE IF NOT EXISTS `programme_profiles` (
	`slug` text PRIMARY KEY NOT NULL,
	`code` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'independent' NOT NULL,
	`objectives` text DEFAULT '' NOT NULL,
	`institution` text DEFAULT '' NOT NULL,
	`logo_url` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`ownership` text DEFAULT '' NOT NULL,
	`coordinator_email` text DEFAULT '' NOT NULL,
	`certificate_authority` text DEFAULT 'Short Course Studio' NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `programme_policies` (
	`slug` text PRIMARY KEY NOT NULL,
	`json` text DEFAULT '{}' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_by` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `programme_staff` (
	`email` text NOT NULL,
	`programme` text NOT NULL,
	`role` text DEFAULT 'coordinator' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`email`, `programme`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course_approvals` (
	`slug` text PRIMARY KEY NOT NULL,
	`origin` text DEFAULT 'scs' NOT NULL,
	`stage` text DEFAULT 'created' NOT NULL,
	`faculty_id` text DEFAULT '' NOT NULL,
	`approved_fee` integer,
	`note` text DEFAULT '' NOT NULL,
	`updated_by` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `expert_profiles` (
	`faculty_id` text PRIMARY KEY NOT NULL,
	`category` text DEFAULT 'industry' NOT NULL,
	`organisation` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`experience` text DEFAULT '' NOT NULL,
	`expertise` text DEFAULT '' NOT NULL,
	`availability` text DEFAULT '' NOT NULL,
	`portfolio_url` text DEFAULT '' NOT NULL,
	`declaration_at` text DEFAULT '' NOT NULL,
	`review_status` text DEFAULT 'submitted' NOT NULL,
	`demo_required` integer DEFAULT 0 NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `expert_reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`faculty_id` text NOT NULL,
	`status` text NOT NULL,
	`reviewer` text NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `expert_reviews_faculty` ON `expert_reviews` (`faculty_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course_engagements` (
	`id` text PRIMARY KEY NOT NULL,
	`programme` text NOT NULL,
	`slug` text NOT NULL,
	`batch` text DEFAULT '' NOT NULL,
	`faculty_id` text NOT NULL,
	`status` text DEFAULT 'proposed' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `course_engagements_course` ON `course_engagements` (`slug`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `engagement_terms` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`engagement_id` text NOT NULL,
	`version` integer NOT NULL,
	`method` text NOT NULL,
	`amount` integer NOT NULL,
	`basis` text DEFAULT 'eligible_paid' NOT NULL,
	`refund_treatment` text DEFAULT '' NOT NULL,
	`payout_terms` text DEFAULT '' NOT NULL,
	`approval` text DEFAULT 'draft' NOT NULL,
	`valid_from` text DEFAULT '' NOT NULL,
	`approved_by` text DEFAULT '' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `engagement_terms_version` ON `engagement_terms` (`engagement_id`,`version`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `engagement_adjustments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`engagement_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `engagement_adjustments_eng` ON `engagement_adjustments` (`engagement_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `content_ownership` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`batch` text DEFAULT '' NOT NULL,
	`item` text NOT NULL,
	`origin` text DEFAULT 'scs' NOT NULL,
	`owner` text DEFAULT 'scs' NOT NULL,
	`creator` text DEFAULT '' NOT NULL,
	`uploader` text DEFAULT '' NOT NULL,
	`usage` text DEFAULT '' NOT NULL,
	`recording_allowed` integer DEFAULT 0 NOT NULL,
	`reuse_allowed` integer DEFAULT 0 NOT NULL,
	`agreement_ref` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `content_ownership_course` ON `content_ownership` (`slug`,`batch`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `batch_reschedule_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`old_schedule` text DEFAULT '' NOT NULL,
	`new_schedule` text DEFAULT '' NOT NULL,
	`reason` text NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `certificate_templates` (
	`programme` text PRIMARY KEY NOT NULL,
	`authority` text DEFAULT 'Short Course Studio' NOT NULL,
	`signatory` text DEFAULT '' NOT NULL,
	`show_logo` integer DEFAULT 1 NOT NULL,
	`show_qr` integer DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `programs` (`slug`,`name`,`tagline`,`description`,`audience`,`stage_order`,`colour`,`glb`,`visible`,`created_at`) VALUES ('scs-independent','SCS Independent Programme','Expert-led short certification courses','Independent short courses delivered under the Short Course Studio brand by approved experts.','Students and professionals',50,'#1d4ed8',0,0,'2026-12-30');
--> statement-breakpoint
INSERT OR IGNORE INTO `programme_profiles` (`slug`,`code`,`kind`,`status`,`certificate_authority`,`updated_at`) VALUES ('step','STEP','institutional','active','Institution and Short Course Studio','2026-12-30'),('scs-independent','SCSI','independent','active','Short Course Studio','2026-12-30');
--> statement-breakpoint
INSERT OR IGNORE INTO `programme_policies` (`slug`,`json`,`version`,`updated_by`,`updated_at`) VALUES ('scs-independent','{"minPaid":500,"maxCapacity":0,"payment":"full_upfront","installments":false,"externalExperts":true,"expertApprovalRequired":true,"deliveryModes":["online","offline","hybrid"],"facultyCategories":["academic","industry","subject_expert","corporate_trainer","independent_educator","researcher","other"],"demoRequired":false,"certificateAuthority":"Short Course Studio"}',1,'system','2026-12-30');
