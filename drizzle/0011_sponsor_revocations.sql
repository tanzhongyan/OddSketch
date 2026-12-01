CREATE TABLE "sponsor_revocations" (
	"order_id" uuid PRIMARY KEY NOT NULL,
	"player_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sponsor_revocations" ENABLE ROW LEVEL SECURITY;