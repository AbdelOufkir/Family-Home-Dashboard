CREATE TABLE `display_plans` (
  `household_id` text PRIMARY KEY NOT NULL,
  `context` text NOT NULL DEFAULT '',
  `priorities` text NOT NULL DEFAULT '[]',
  `planned_at` integer NOT NULL DEFAULT 0,
  `attempted_at` integer NOT NULL DEFAULT 0,
  `day` text NOT NULL DEFAULT '',
  `calls` integer NOT NULL DEFAULT 0
);
