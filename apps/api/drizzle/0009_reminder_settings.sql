CREATE TYPE "public"."low_stock_repeat" AS ENUM('once', 'daily', 'weekly');--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "low_stock_repeat" "low_stock_repeat" DEFAULT 'once' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "pillbox_day" smallint DEFAULT 1;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_pillbox_day" CHECK ("user_settings"."pillbox_day" between 1 and 7);