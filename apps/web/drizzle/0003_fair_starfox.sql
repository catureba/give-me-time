CREATE TABLE `circle_members` (
	`circle_id` text NOT NULL,
	`person_id` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`circle_id`, `person_id`)
);
--> statement-breakpoint
CREATE TABLE `circles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`color` text,
	`description` text DEFAULT '' NOT NULL,
	`places` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `google_links` (
	`calendar_id` text NOT NULL,
	`key` text NOT NULL,
	`event_id` text NOT NULL,
	`owner` text NOT NULL,
	`snapshot` text,
	`series_event_id` text,
	`day` text,
	PRIMARY KEY(`calendar_id`, `key`)
);
--> statement-breakpoint
CREATE INDEX `google_links_event_idx` ON `google_links` (`calendar_id`,`event_id`);--> statement-breakpoint
CREATE TABLE `google_sync` (
	`id` text PRIMARY KEY NOT NULL,
	`refresh_token` text NOT NULL,
	`calendar_id` text DEFAULT 'primary' NOT NULL,
	`direction` text DEFAULT 'off' NOT NULL,
	`birthdays` integer DEFAULT true NOT NULL,
	`sync_token` text,
	`last_sync_at` text,
	`last_report` text,
	`locked_until` text
);
--> statement-breakpoint
CREATE TABLE `people` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`nickname` text DEFAULT '' NOT NULL,
	`photo` text,
	`emails` text NOT NULL,
	`phones` text NOT NULL,
	`birthday` text,
	`city` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `relationships` (
	`id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`related_id` text NOT NULL,
	`type` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `api_tokens` ADD `people` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `oauth_grants` ADD `people` integer DEFAULT false NOT NULL;