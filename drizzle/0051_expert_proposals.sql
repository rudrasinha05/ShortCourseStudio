-- External expert course proposals (Model B). Additive only: new tables, no ALTER/DROP/DELETE on existing data.
CREATE TABLE IF NOT EXISTS `expert_proposal_details` (
	`proposal_id` text PRIMARY KEY NOT NULL,
	`objectives` text DEFAULT '' NOT NULL,
	`curriculum` text DEFAULT '' NOT NULL,
	`duration` text DEFAULT '' NOT NULL,
	`delivery` text DEFAULT 'online' NOT NULL,
	`prerequisites` text DEFAULT '' NOT NULL,
	`assessment` text DEFAULT '' NOT NULL,
	`proposed_dates` text DEFAULT '' NOT NULL,
	`price_paise` integer DEFAULT 0 NOT NULL,
	`links` text DEFAULT '' NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `expert_proposal_reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`proposal_id` text NOT NULL,
	`status` text NOT NULL,
	`reviewer` text NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `expert_proposal_reviews_proposal` ON `expert_proposal_reviews` (`proposal_id`);
