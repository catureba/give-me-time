CREATE TABLE `api_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`hash` text NOT NULL,
	`created_at` text NOT NULL,
	`last_used_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_tokens_hash_unique` ON `api_tokens` (`hash`);--> statement-breakpoint
CREATE TABLE `completions` (
	`task_id` text PRIMARY KEY NOT NULL,
	`xp` integer NOT NULL,
	`date` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` text NOT NULL,
	`action` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `history_task_idx` ON `history` (`task_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`links` text NOT NULL,
	`images` text NOT NULL,
	`priority` integer NOT NULL,
	`difficulty` text NOT NULL,
	`estimate_min` integer NOT NULL,
	`status` text NOT NULL,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text,
	`start_min` integer,
	`end_min` integer,
	`started_at` text,
	`completed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tasks_date_idx` ON `tasks` (`date`);--> statement-breakpoint
CREATE INDEX `tasks_status_idx` ON `tasks` (`status`);