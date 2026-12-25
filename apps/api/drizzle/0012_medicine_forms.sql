CREATE TYPE "public"."medicine_form" AS ENUM('tablet', 'capsule', 'sachet', 'syrup', 'drops', 'inhaler', 'injection', 'patch', 'cream');--> statement-breakpoint
ALTER TYPE "public"."time_of_day" ADD VALUE 'afternoon' BEFORE 'evening';--> statement-breakpoint
ALTER TYPE "public"."time_of_day" ADD VALUE 'bedtime';--> statement-breakpoint
ALTER TABLE "medicines" ADD COLUMN "form" "medicine_form" DEFAULT 'tablet' NOT NULL;--> statement-breakpoint
ALTER TABLE "medicines" ADD COLUMN "in_pillbox" boolean DEFAULT true NOT NULL;