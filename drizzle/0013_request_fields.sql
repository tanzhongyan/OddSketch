CREATE TABLE "campaign_images" (
	"campaign_id" uuid PRIMARY KEY NOT NULL,
	"content_type" varchar(16) NOT NULL,
	"bytes" "bytea" NOT NULL,
	"alt_text" varchar(140) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_images_content_type_values" CHECK ("campaign_images"."content_type" in ('image/png', 'image/jpeg', 'image/webp')),
	CONSTRAINT "campaign_images_bytes_size" CHECK (octet_length("campaign_images"."bytes") between 1 and 262144),
	CONSTRAINT "campaign_images_alt_length" CHECK (char_length("campaign_images"."alt_text") >= 1)
);
--> statement-breakpoint
ALTER TABLE "campaign_images" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "campaign_places" (
	"campaign_id" uuid NOT NULL,
	"place" integer NOT NULL,
	"cosmetic_id" varchar(64) NOT NULL,
	"points" integer,
	CONSTRAINT "campaign_places_campaign_id_place_pk" PRIMARY KEY("campaign_id","place"),
	CONSTRAINT "campaign_places_place_range" CHECK ("campaign_places"."place" between 1 and 3),
	CONSTRAINT "campaign_places_points_range" CHECK ("campaign_places"."points" is null or "campaign_places"."points" between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "campaign_places" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "link" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_entries" ADD COLUMN "mu" double precision DEFAULT 25 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_entries" ADD COLUMN "sigma" double precision DEFAULT 8.333333333333334 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_entries" ADD COLUMN "place" integer;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "requester_name" varchar(60);--> statement-breakpoint
UPDATE "campaigns" SET "description" = coalesce(nullif(left(btrim(regexp_replace("brief", '[[:cntrl:]]+', ' ', 'g')), 140), ''), 'Draw something'), "requester_name" = nullif(left(btrim("brand"), 60), '');--> statement-breakpoint
UPDATE "campaigns" SET "link" = null WHERE "requester_name" is null;--> statement-breakpoint
ALTER TABLE "campaigns" ALTER COLUMN "description" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "entry_points" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "votes" ADD COLUMN "winner_side" varchar(5);--> statement-breakpoint
UPDATE "votes" SET "winner_side" = CASE WHEN "winner_id" = "ad_low_id" THEN 'left' ELSE 'right' END;--> statement-breakpoint
ALTER TABLE "votes" ALTER COLUMN "winner_side" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_images" ADD CONSTRAINT "campaign_images_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_places" ADD CONSTRAINT "campaign_places_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_places" ADD CONSTRAINT "campaign_places_cosmetic_id_cosmetics_id_fk" FOREIGN KEY ("cosmetic_id") REFERENCES "public"."cosmetics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_entries" ADD CONSTRAINT "ad_entries_place_range" CHECK ("ad_entries"."place" is null or "ad_entries"."place" between 1 and 3);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_description_length" CHECK (char_length("campaigns"."description") between 1 and 140);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_link_needs_requester" CHECK ("campaigns"."requester_name" is not null or "campaigns"."link" is null);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_entry_points_range" CHECK ("campaigns"."entry_points" between 0 and 200);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_slots_range" CHECK ("campaigns"."slots" between 1 and 12);--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_winner_side_values" CHECK ("votes"."winner_side" in ('left', 'right'));--> statement-breakpoint
ALTER TABLE "ad_entries" DROP COLUMN "elo";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "brand";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "brief";--> statement-breakpoint
ALTER TABLE "campaigns" DROP COLUMN "prize";
