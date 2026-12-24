ALTER TABLE "calendar_members" DROP CONSTRAINT "calendar_members_invitation_token_unique";--> statement-breakpoint
ALTER TABLE "calendar_members" DROP COLUMN "invitation_token";