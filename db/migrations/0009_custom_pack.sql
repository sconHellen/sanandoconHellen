DROP INDEX "custom_meditations_order_uq";--> statement-breakpoint
ALTER TABLE "custom_meditations" ADD COLUMN "order_slot" smallint;--> statement-breakpoint
UPDATE "custom_meditations" SET "order_slot" = 1 WHERE "order_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_meditations_order_slot_uq" ON "custom_meditations" USING btree ("order_id","order_slot");