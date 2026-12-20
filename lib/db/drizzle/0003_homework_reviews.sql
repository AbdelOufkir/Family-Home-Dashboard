CREATE TABLE `homework_checks` (
	`key` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`month` text NOT NULL,
	`result` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `homework_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`member_id` integer NOT NULL,
	`external_key` text NOT NULL,
	`payload` text NOT NULL,
	`sent` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `homework_reviews_external_key_unique` ON `homework_reviews` (`external_key`);