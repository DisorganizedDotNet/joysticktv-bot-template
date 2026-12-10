CREATE TABLE `hellos` (
	`channel_id` text NOT NULL,
	`username` text NOT NULL,
	`name` text NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`last_at` integer NOT NULL,
	PRIMARY KEY(`channel_id`, `username`)
);
