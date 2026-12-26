ALTER TABLE "push_devices" ADD COLUMN "activity_token" text;--> statement-breakpoint
ALTER TABLE "push_devices" ADD COLUMN "activity_shown_through" timestamp with time zone DEFAULT now() NOT NULL;