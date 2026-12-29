CREATE TABLE IF NOT EXISTS `course_subjects` (
	`slug` text PRIMARY KEY NOT NULL,
	`track` text NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `course_subjects` (`slug`,`track`)
SELECT slug,'Cloud Computing & DevOps' FROM `course_catalogue` WHERE json_extract(definition,'$.title') LIKE 'AWS Cloud & DevOps%' AND json_extract(definition,'$.track')='Computer Science and Engineering';
--> statement-breakpoint
INSERT OR IGNORE INTO `course_subjects` (`slug`,`track`)
SELECT 'faculty-'||id,'Cloud Computing & DevOps' FROM `faculty_proposals` WHERE title LIKE 'AWS Cloud & DevOps%' AND track='Computer Science and Engineering';
