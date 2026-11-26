ALTER TABLE "campaigns" ADD COLUMN "is_seed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "is_seed" boolean DEFAULT false NOT NULL;