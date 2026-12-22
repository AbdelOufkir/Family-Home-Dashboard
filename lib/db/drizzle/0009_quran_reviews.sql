CREATE TABLE `quran_reviews` (
  `household_id` text NOT NULL,
  `member_id` integer NOT NULL REFERENCES `family_members`(`id`) ON DELETE cascade,
  `surah` integer NOT NULL,
  `review_number` integer NOT NULL,
  `reviewed_at` integer NOT NULL,
  `outcome` text NOT NULL,
  `interval_days` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quran_reviews_key` ON `quran_reviews` (`household_id`,`member_id`,`surah`,`review_number`);
