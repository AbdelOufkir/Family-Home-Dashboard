CREATE TABLE `homework_inboxes` (
	`household_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`encrypted_tokens` text NOT NULL,
	`revision` text NOT NULL,
	`recipients` text NOT NULL,
	`synced` integer,
	`last_error` text,
	`processed` text NOT NULL
);
