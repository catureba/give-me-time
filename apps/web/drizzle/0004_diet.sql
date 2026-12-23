CREATE TABLE `diet_goals` (
	`id` integer PRIMARY KEY NOT NULL,
	`kcal` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`fiber` real
);
--> statement-breakpoint
CREATE TABLE `food_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`meal` text NOT NULL,
	`food_id` text NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`amount` real NOT NULL,
	`measure` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`kcal` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`fiber` real,
	`sugar` real,
	`sat_fat` real,
	`sodium` real,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `food_entries_date_idx` ON `food_entries` (`date`);--> statement-breakpoint
CREATE TABLE `foods` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`brand` text DEFAULT '' NOT NULL,
	`unit` text NOT NULL,
	`servings` text NOT NULL,
	`aliases` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`recipe` text,
	`kcal` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`fiber` real,
	`sugar` real,
	`sat_fat` real,
	`sodium` real,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
