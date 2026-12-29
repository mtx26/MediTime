-- Links left behind by accounts already deleted: nobody answers for them any more.
DELETE FROM "calendar_links" WHERE "created_by" IS NULL;--> statement-breakpoint
ALTER TABLE "calendar_links" DROP CONSTRAINT "calendar_links_created_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "calendar_links" ALTER COLUMN "created_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "calendar_links" ADD CONSTRAINT "calendar_links_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;