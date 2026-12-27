CREATE TABLE `agent_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`seq` integer NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`input_json` text,
	`output_json` text,
	`duration_ms` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `audit_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_agent_steps_run_seq` ON `agent_steps` (`run_id`,`seq`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`event` text NOT NULL,
	`ref_type` text NOT NULL,
	`ref_id` text NOT NULL,
	`before_json` text,
	`after_json` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_audit_logs_created` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `audit_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_id` text NOT NULL,
	`instruction` text NOT NULL,
	`status` text NOT NULL,
	`plan_json` text,
	`totals_json` text,
	`step_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `import_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_audit_runs_batch` ON `audit_runs` (`batch_id`);--> statement-breakpoint
CREATE TABLE `cases` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`category` text NOT NULL,
	`order_id` text NOT NULL,
	`return_id` text,
	`expected_amount` integer NOT NULL,
	`actual_amount` integer NOT NULL,
	`loss_amount` integer NOT NULL,
	`confidence` real NOT NULL,
	`verdict` text NOT NULL,
	`evidence_json` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `audit_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_cases_run` ON `cases` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_cases_order` ON `cases` (`order_id`);--> statement-breakpoint
CREATE TABLE `courier_rules` (
	`courier` text PRIMARY KEY NOT NULL,
	`price_per_kg` integer NOT NULL,
	`min_kg` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `dispute_tickets` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`channel` text NOT NULL,
	`amount` integer NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'submitted' NOT NULL,
	`pdf_key` text,
	`pdf_blob` blob,
	`created_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_dispute_tickets_case` ON `dispute_tickets` (`case_id`);--> statement-breakpoint
CREATE TABLE `fee_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`channel` text NOT NULL,
	`category` text NOT NULL,
	`component` text NOT NULL,
	`rate` real NOT NULL,
	`max_amount` integer,
	`program` text DEFAULT 'standard' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_fee_rules_lookup` ON `fee_rules` (`channel`,`category`,`component`);--> statement-breakpoint
CREATE TABLE `import_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text NOT NULL,
	`source` text NOT NULL,
	`period` text NOT NULL,
	`row_count` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_import_batches_store` ON `import_batches` (`store_id`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`action_id` text NOT NULL,
	`channel` text NOT NULL,
	`target` text NOT NULL,
	`status` text NOT NULL,
	`provider_response` text,
	`sent_at` text NOT NULL,
	FOREIGN KEY (`action_id`) REFERENCES `proposed_actions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_notifications_action` ON `notifications` (`action_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` text NOT NULL,
	`order_id` text NOT NULL,
	`channel` text NOT NULL,
	`order_date` text NOT NULL,
	`completed_date` text,
	`status` text NOT NULL,
	`sku` text NOT NULL,
	`qty` integer NOT NULL,
	`item_price` integer NOT NULL,
	`seller_voucher` integer DEFAULT 0 NOT NULL,
	`admin_fee` integer DEFAULT 0 NOT NULL,
	`service_fee` integer DEFAULT 0 NOT NULL,
	`payment_fee` integer DEFAULT 0 NOT NULL,
	`courier` text NOT NULL,
	`awb` text NOT NULL,
	`charged_weight_g` integer NOT NULL,
	`shipping_fee_charged` integer NOT NULL,
	`buyer_paid_shipping` integer DEFAULT 0 NOT NULL,
	`settlement_amount` integer,
	`settlement_date` text,
	FOREIGN KEY (`batch_id`) REFERENCES `import_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_orders_batch` ON `orders` (`batch_id`);--> statement-breakpoint
CREATE INDEX `idx_orders_order_id` ON `orders` (`order_id`);--> statement-breakpoint
CREATE INDEX `idx_orders_awb` ON `orders` (`awb`);--> statement-breakpoint
CREATE TABLE `proposed_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`case_id` text,
	`action_type` text NOT NULL,
	`payload_json` text NOT NULL,
	`rationale` text NOT NULL,
	`risk_level` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`decided_by` text,
	`decided_at` text,
	`decision_note` text,
	`edited_payload_json` text,
	FOREIGN KEY (`run_id`) REFERENCES `audit_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_proposed_actions_run` ON `proposed_actions` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_proposed_actions_status` ON `proposed_actions` (`status`);--> statement-breakpoint
CREATE TABLE `returns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` text NOT NULL,
	`return_id` text NOT NULL,
	`order_id` text NOT NULL,
	`request_date` text NOT NULL,
	`reason` text NOT NULL,
	`reason_text` text DEFAULT '' NOT NULL,
	`buyer_evidence` text NOT NULL,
	`refund_amount` integer NOT NULL,
	`status` text NOT NULL,
	`refunded_at` text,
	`warehouse_received_at` text,
	`condition_on_receipt` text,
	FOREIGN KEY (`batch_id`) REFERENCES `import_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_returns_batch` ON `returns` (`batch_id`);--> statement-breakpoint
CREATE INDEX `idx_returns_order_id` ON `returns` (`order_id`);--> statement-breakpoint
CREATE INDEX `idx_returns_return_id` ON `returns` (`return_id`);--> statement-breakpoint
CREATE TABLE `sku_master` (
	`sku` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`weight_g` integer NOT NULL,
	`length_cm` real NOT NULL,
	`width_cm` real NOT NULL,
	`height_cm` real NOT NULL,
	`packaging_g` integer NOT NULL,
	`hpp` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stores` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_email` text NOT NULL,
	`telegram_chat_id` text
);
