CREATE TABLE IF NOT EXISTS `seat_holds` (
	`application_id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`batch` text NOT NULL,
	`held_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `seat_holds_batch_status` ON `seat_holds` (`slug`,`batch`,`status`,`expires_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `late_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`order_id` text,
	`payment_id` text,
	`amount` integer NOT NULL,
	`payment_mode` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending_admin' NOT NULL,
	`target_batch` text,
	`resolved_by` text,
	`resolved_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `late_payments_payment_id_unique` ON `late_payments` (`payment_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `late_payments_status` ON `late_payments` (`status`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `payment_refunds` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`payment_id` text,
	`gateway_refund_id` text,
	`amount` integer NOT NULL,
	`kind` text DEFAULT 'standard' NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`requested_by` text NOT NULL,
	`approved_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `payment_refunds_gateway_refund_id_unique` ON `payment_refunds` (`gateway_refund_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `payment_refunds_application_status` ON `payment_refunds` (`application_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `payment_disputes` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`payment_id` text,
	`gateway_dispute_id` text,
	`status` text DEFAULT 'open' NOT NULL,
	`access_paused` integer DEFAULT 1 NOT NULL,
	`linked_refund_id` text,
	`notes` text DEFAULT '' NOT NULL,
	`opened_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `payment_disputes_gateway_dispute_id_unique` ON `payment_disputes` (`gateway_dispute_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `payment_disputes_application_status` ON `payment_disputes` (`application_id`,`status`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `payment_webhook_events` (
	`event_key` text PRIMARY KEY NOT NULL,
	`event_type` text NOT NULL,
	`payment_mode` text NOT NULL,
	`received_at` integer NOT NULL,
	`outcome` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `offline_payment_proofs` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`reference` text NOT NULL,
	`amount` integer NOT NULL,
	`proof_key` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`reviewed_by` text,
	`reviewed_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `offline_payment_proofs_application` ON `offline_payment_proofs` (`application_id`,`status`);
