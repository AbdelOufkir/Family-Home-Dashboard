CREATE TABLE `quran_goals` (
  `household_id` text NOT NULL,
  `member_id` integer NOT NULL,
  `surah` integer NOT NULL,
  `daily_target` integer NOT NULL DEFAULT 1,
  `ayah_xp` integer NOT NULL DEFAULT 10,
  `completion_xp_per_ayah` integer NOT NULL DEFAULT 5,
  FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quran_goals_key` ON `quran_goals` (`household_id`, `member_id`, `surah`);
--> statement-breakpoint
CREATE TABLE `quran_ayah_progress` (
  `household_id` text NOT NULL,
  `member_id` integer NOT NULL,
  `surah` integer NOT NULL,
  `ayah` integer NOT NULL,
  `verified_at` integer NOT NULL,
  FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quran_ayah_progress_key` ON `quran_ayah_progress` (`household_id`, `member_id`, `surah`, `ayah`);
--> statement-breakpoint
CREATE TABLE `quran_surah_progress` (
  `household_id` text NOT NULL,
  `member_id` integer NOT NULL,
  `surah` integer NOT NULL,
  `verified_at` integer NOT NULL,
  FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quran_surah_progress_key` ON `quran_surah_progress` (`household_id`, `member_id`, `surah`);
--> statement-breakpoint
CREATE TABLE `xp_transactions` (
  `household_id` text NOT NULL,
  `member_id` integer NOT NULL,
  `event_key` text NOT NULL,
  `points` integer NOT NULL,
  `created_at` integer NOT NULL,
  FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `xp_transactions_key` ON `xp_transactions` (`household_id`, `member_id`, `event_key`);
