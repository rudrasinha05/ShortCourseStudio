CREATE TABLE `faculty_profile_submissions` (
	`account_id` text PRIMARY KEY NOT NULL,
	`revision` text NOT NULL,
	`name` text NOT NULL,
	`department` text NOT NULL,
	`designation` text NOT NULL,
	`qualification` text NOT NULL,
	`bio` text NOT NULL,
	`submitted_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `faculty_accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
