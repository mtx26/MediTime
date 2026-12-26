CREATE TABLE "catalog_sources" (
	"source" text PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"refreshed_at" timestamp with time zone,
	"rows" integer
);
--> statement-breakpoint
DROP INDEX "medicine_catalog_name_idx";--> statement-breakpoint
ALTER TABLE "medicine_catalog" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "medicine_catalog" ADD COLUMN "source_key" text;--> statement-breakpoint
CREATE INDEX "medicine_catalog_search_idx" ON "medicine_catalog" USING btree (lower("name") text_pattern_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "medicine_catalog_source_key_idx" ON "medicine_catalog" USING btree ("source","source_key");