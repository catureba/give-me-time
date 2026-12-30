CREATE TABLE `diet_profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`sex` text NOT NULL,
	`birth_year` integer NOT NULL,
	`height_cm` real NOT NULL,
	`activity` text NOT NULL,
	`objective` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `goal_history` (
	`date` text PRIMARY KEY NOT NULL,
	`kcal` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`fiber` real
);
--> statement-breakpoint
INSERT INTO `goal_history` (`date`, `kcal`, `protein`, `carbs`, `fat`, `fiber`) SELECT '2000-01-01', `kcal`, `protein`, `carbs`, `fat`, `fiber` FROM `diet_goals` WHERE `id` = 1;
