ALTER TABLE "stock_movements" ADD COLUMN "intake_date" date;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "time_of_day" time_of_day;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_one_missed" ON "stock_movements" USING btree ("medicine_id","intake_date","time_of_day") WHERE "stock_movements"."reason" = 'missed_intake';