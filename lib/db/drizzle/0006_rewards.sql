CREATE TABLE `rewards` (
  `household_id` text NOT NULL,
  `id` text NOT NULL,
  `title` text NOT NULL,
  `cost` integer NOT NULL,
  `enabled` integer NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rewards_key` ON `rewards` (`household_id`, `id`);
--> statement-breakpoint
CREATE TABLE `reward_redemptions` (
  `household_id` text NOT NULL,
  `id` text NOT NULL,
  `member_id` integer NOT NULL,
  `reward_id` text NOT NULL,
  `title` text NOT NULL,
  `cost` integer NOT NULL,
  `created_at` integer NOT NULL,
  FOREIGN KEY (`member_id`) REFERENCES `family_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reward_redemptions_key` ON `reward_redemptions` (`household_id`, `id`);
