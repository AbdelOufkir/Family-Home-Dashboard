CREATE TABLE `service_tokens` (
	`name` text PRIMARY KEY NOT NULL,
	`encrypted_value` text NOT NULL,
	`created_at` integer NOT NULL
);
