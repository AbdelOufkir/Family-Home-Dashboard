CREATE TABLE `family_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`household_id` text DEFAULT 'home' NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`role` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `members_household_idx` ON `family_members` (`household_id`);--> statement-breakpoint
CREATE TABLE `assignments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`household_id` text DEFAULT 'home' NOT NULL,
	`title` text NOT NULL,
	`subject` text NOT NULL,
	`member_id` integer NOT NULL,
	`due_date` text,
	`kind` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`source_url` text,
	`external_key` text,
	`classroom_connection_id` text,
	`submission_state` text,
	`late` integer DEFAULT false NOT NULL,
	`due_at` integer,
	FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`classroom_connection_id`) REFERENCES `classroom_connections`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `assignments_household_due_idx` ON `assignments` (`household_id`,`due_date`);--> statement-breakpoint
CREATE UNIQUE INDEX `assignments_external_key` ON `assignments` (`external_key`);--> statement-breakpoint
CREATE TABLE `family_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`household_id` text DEFAULT 'home' NOT NULL,
	`title` text NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`all_day` integer DEFAULT false NOT NULL,
	`member_id` integer,
	`location` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`import_key` text,
	FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `family_events_import_key_unique` ON `family_events` (`import_key`);--> statement-breakpoint
CREATE INDEX `events_household_start_idx` ON `family_events` (`household_id`,`start_at`);--> statement-breakpoint
CREATE TABLE `household_settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `households` (
	`id` text PRIMARY KEY NOT NULL,
	`preferences` text NOT NULL,
	`onboarded` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `household_plugins` (
	`household_id` text NOT NULL,
	`plugin_id` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`config` text NOT NULL,
	`config_version` integer DEFAULT 1 NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`household_id`, `plugin_id`)
);
--> statement-breakpoint
CREATE TABLE `google_connections` (
	`household_id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`account_label` text NOT NULL,
	`encrypted_tokens` text NOT NULL,
	`revision` text NOT NULL,
	`scopes` text NOT NULL,
	`summary` text NOT NULL,
	`last_synced_at` integer,
	`last_error` text,
	`lease_until` integer
);
--> statement-breakpoint
CREATE TABLE `google_oauth_states` (
	`hash` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`encrypted_verifier` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `classroom_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`member_id` integer NOT NULL,
	`account_id` text NOT NULL,
	`account_label` text NOT NULL,
	`encrypted_tokens` text NOT NULL,
	`revision` text NOT NULL,
	`last_synced_at` integer,
	`last_error` text,
	`lease_until` integer,
	FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `classroom_household_member_key` ON `classroom_connections` (`household_id`,`member_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `classroom_household_account_key` ON `classroom_connections` (`household_id`,`account_id`);--> statement-breakpoint
CREATE TABLE `classroom_oauth_states` (
	`hash` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`member_id` integer NOT NULL,
	`encrypted_verifier` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
