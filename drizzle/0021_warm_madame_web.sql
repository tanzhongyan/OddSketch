ALTER TABLE "webhook_events" ADD COLUMN "order_id" uuid;--> statement-breakpoint
CREATE INDEX "webhook_events_order_idx" ON "webhook_events" USING btree ("order_id");