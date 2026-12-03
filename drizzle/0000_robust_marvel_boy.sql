CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`sender` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_messages_room` ON `chat_messages` (`room_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `chat_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`nickname` text NOT NULL,
	`state` text DEFAULT 'idle' NOT NULL,
	`room_id` text,
	`last_peer` text,
	`heartbeat` integer NOT NULL,
	`created_at` integer NOT NULL,
	`typing_at` integer DEFAULT 0 NOT NULL,
	`last_sent` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_sessions_token_hash_unique` ON `chat_sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `idx_sessions_queue` ON `chat_sessions` (`state`,`heartbeat`);--> statement-breakpoint
CREATE INDEX `idx_sessions_room` ON `chat_sessions` (`room_id`);