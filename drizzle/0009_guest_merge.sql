ALTER TABLE "players" ADD COLUMN "merged_into" uuid;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "merged_at" timestamp with time zone;