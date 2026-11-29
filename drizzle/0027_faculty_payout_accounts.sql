CREATE TABLE `faculty_payout_accounts` (
	`faculty_id` text PRIMARY KEY NOT NULL,
	`encrypted_details` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`faculty_id`) REFERENCES `faculty_profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
