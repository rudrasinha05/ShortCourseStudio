CREATE TABLE IF NOT EXISTS `programs` (
	`slug` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`tagline` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`audience` text DEFAULT '' NOT NULL,
	`stage_order` integer DEFAULT 100 NOT NULL,
	`colour` text DEFAULT '#0f766e' NOT NULL,
	`glb` integer DEFAULT 0 NOT NULL,
	`visible` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `course_programs` (
	`slug` text PRIMARY KEY NOT NULL,
	`program` text NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `programs` (`slug`,`name`,`tagline`,`description`,`audience`,`stage_order`,`colour`,`glb`,`visible`,`created_at`) VALUES ('step','STEP','Skill Training and Enhancement Program','Faculty-led, industry-aligned certification courses with hands-on training and CodeChef-verified assessments.','B.Tech students',50,'#0f766e',1,1,'2026-12-29T00:00:00.000Z');
