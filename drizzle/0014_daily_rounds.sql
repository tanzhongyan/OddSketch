ALTER TABLE "daily_submissions" DROP CONSTRAINT "daily_submissions_player_date_uniq";--> statement-breakpoint
DROP INDEX "daily_submissions_date_label_valid_idx";--> statement-breakpoint
DROP INDEX "daily_submissions_label_valid_idx";--> statement-breakpoint
ALTER TABLE "daily_prompts" ADD COLUMN "theme_ids" text[];--> statement-breakpoint
UPDATE "daily_prompts" SET "theme_ids" = array_fill("theme_id"::text, ARRAY[7]) WHERE "theme_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "daily_prompts" ALTER COLUMN "theme_ids" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_submissions" ADD COLUMN "round" smallint;--> statement-breakpoint
UPDATE "daily_submissions" SET "round" = 1 WHERE "round" IS NULL;--> statement-breakpoint
ALTER TABLE "daily_submissions" ALTER COLUMN "round" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_submissions" ADD COLUMN "tier" smallint;--> statement-breakpoint
CREATE INDEX "daily_submissions_date_round_label_valid_idx" ON "daily_submissions" USING btree ("date","round","label") WHERE "daily_submissions"."valid";--> statement-breakpoint
CREATE INDEX "daily_submissions_date_round_idx" ON "daily_submissions" USING btree ("date","round");--> statement-breakpoint
ALTER TABLE "daily_submissions" ADD CONSTRAINT "daily_submissions_player_date_round_uniq" UNIQUE("player_id","date","round");--> statement-breakpoint
ALTER TABLE "daily_prompts" ADD CONSTRAINT "daily_prompts_theme_ids_length" CHECK (cardinality("daily_prompts"."theme_ids") = 7);--> statement-breakpoint
ALTER TABLE "daily_submissions" ADD CONSTRAINT "daily_submissions_round_range" CHECK ("daily_submissions"."round" between 1 and 7);--> statement-breakpoint
ALTER TABLE "daily_submissions" ADD CONSTRAINT "daily_submissions_tier_range" CHECK ("daily_submissions"."tier" is null or "daily_submissions"."tier" between 1 and 6);--> statement-breakpoint
ALTER TABLE "daily_prompts" DROP COLUMN "theme_id";--> statement-breakpoint
ALTER TABLE "daily_prompts" DROP COLUMN "prompt";--> statement-breakpoint
ALTER TABLE "daily_prompts" DROP COLUMN "classes";--> statement-breakpoint
ALTER TABLE "daily_submissions" DROP COLUMN "stratum";
