-- Safe only before launch: this migration deletes every inventory row. It aborts when any row belongs to a player who is not a seed player.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "inventory" i LEFT JOIN "players" p ON p."id" = i."player_id"
    WHERE p."is_seed" IS NOT TRUE
  ) THEN
    RAISE EXCEPTION 'inventory holds rows of real players; migration 0006 would delete them';
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE "cosmetics" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"kind" varchar(16) NOT NULL,
	"name" varchar(40) NOT NULL,
	"description" varchar(80) NOT NULL,
	"image" varchar(200) NOT NULL,
	"rarity" varchar(16) NOT NULL,
	"obtain" varchar(16) NOT NULL,
	"price_points" integer,
	"sponsor_tier" varchar(16),
	"stock" integer,
	"ends_at" date,
	"grants_power_up" varchar(16),
	"retired_at" timestamp with time zone,
	CONSTRAINT "cosmetics_kind_values" CHECK ("cosmetics"."kind" in ('tool', 'character', 'pen', 'frame')),
	CONSTRAINT "cosmetics_rarity_values" CHECK ("cosmetics"."rarity" in ('common', 'rare', 'epic', 'limited', 'unobtainable')),
	CONSTRAINT "cosmetics_obtain_values" CHECK ("cosmetics"."obtain" in ('starter', 'points', 'sponsor', 'request', 'event')),
	CONSTRAINT "cosmetics_price_positive" CHECK ("cosmetics"."price_points" > 0),
	CONSTRAINT "cosmetics_stock_nonnegative" CHECK ("cosmetics"."stock" >= 0),
	CONSTRAINT "cosmetics_price_when_points" CHECK (("cosmetics"."price_points" is not null) = ("cosmetics"."obtain" = 'points')),
	CONSTRAINT "cosmetics_stock_when_limited" CHECK (("cosmetics"."stock" is not null) = ("cosmetics"."rarity" = 'limited') and ("cosmetics"."ends_at" is not null) = ("cosmetics"."rarity" = 'limited')),
	CONSTRAINT "cosmetics_tier_when_sponsor" CHECK (("cosmetics"."sponsor_tier" is not null) = ("cosmetics"."obtain" = 'sponsor')),
	CONSTRAINT "cosmetics_unobtainable_obtain" CHECK (("cosmetics"."rarity" = 'unobtainable') = ("cosmetics"."obtain" in ('sponsor', 'request', 'event')))
);
--> statement-breakpoint
ALTER TABLE "cosmetics" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "player_equipped" (
	"player_id" uuid NOT NULL,
	"kind" varchar(16) NOT NULL,
	"cosmetic_id" varchar(64) NOT NULL,
	CONSTRAINT "player_equipped_player_id_kind_pk" PRIMARY KEY("player_id","kind"),
	CONSTRAINT "player_equipped_kind_values" CHECK ("player_equipped"."kind" in ('tool', 'character', 'pen', 'frame'))
);
--> statement-breakpoint
ALTER TABLE "player_equipped" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Rows keyed by the retired placeholder item names have no catalogue row to point at.
DELETE FROM "inventory";--> statement-breakpoint
ALTER TABLE "inventory" DROP CONSTRAINT "inventory_player_item_uniq";--> statement-breakpoint
ALTER TABLE "inventory" DROP CONSTRAINT "inventory_player_id_players_id_fk";
--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "cosmetic_id" varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "source" varchar(16) NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "order_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "player_equipped" ADD CONSTRAINT "player_equipped_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_equipped" ADD CONSTRAINT "player_equipped_cosmetic_id_cosmetics_id_fk" FOREIGN KEY ("cosmetic_id") REFERENCES "public"."cosmetics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_cosmetic_id_cosmetics_id_fk" FOREIGN KEY ("cosmetic_id") REFERENCES "public"."cosmetics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" DROP COLUMN "item";--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_player_cosmetic_uniq" UNIQUE("player_id","cosmetic_id");--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_source_values" CHECK ("inventory"."source" in ('starter', 'shop', 'sponsor', 'campaign', 'event'));