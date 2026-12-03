ALTER TABLE "orders" ADD COLUMN "cosmetic_id" varchar(64);
--> statement-breakpoint
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-2' WHERE "sponsor_tier" = 'sgd-5';--> statement-breakpoint
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-4' WHERE "sponsor_tier" = 'sgd-15';--> statement-breakpoint
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-10' WHERE "sponsor_tier" = 'sgd-50';--> statement-breakpoint
UPDATE "orders" SET "product_key" = 'sponsor_usd_2' WHERE "product_key" = 'sponsor_sgd_5';--> statement-breakpoint
UPDATE "orders" SET "product_key" = 'sponsor_usd_4' WHERE "product_key" = 'sponsor_sgd_15';--> statement-breakpoint
UPDATE "orders" SET "product_key" = 'sponsor_usd_10' WHERE "product_key" = 'sponsor_sgd_50';--> statement-breakpoint
INSERT INTO "cosmetics" ("id", "kind", "name", "description", "image", "rarity", "obtain", "price_points", "sponsor_tier", "stock", "ends_at", "grants_power_up") VALUES
('gold-leaf-crayon', 'pen', 'Gold Leaf Crayon', 'Gold trail that sparkles', '/cosmetics/gold-leaf-crayon.svg', 'unobtainable', 'sponsor', null, 'usd-2', null, null, null),
('cobweb-corner', 'frame', 'Cobweb Corner', 'Cobwebs in two corners and a little spider', '/cosmetics/cobweb-corner.svg', 'unobtainable', 'sponsor', null, 'usd-2', null, null, null),
('bat-trail', 'pen', 'Bat Trail', 'Tiny bats flutter off the stroke', '/cosmetics/bat-trail.svg', 'unobtainable', 'sponsor', null, 'usd-2', null, null, null),
('sir-coinsworth', 'character', 'Sir Coinsworth', 'Ghost in a top hat with a gold monocle', '/cosmetics/sir-coinsworth.svg', 'unobtainable', 'sponsor', null, 'usd-4', null, null, null),
('chesty', 'character', 'Chesty', 'Treasure chest ghost with coins on top', '/cosmetics/chesty.svg', 'unobtainable', 'sponsor', null, 'usd-4', null, null, null),
('count-boo', 'character', 'Count Boo', 'Vampire ghost in a red-lined cape', '/cosmetics/count-boo.svg', 'unobtainable', 'sponsor', null, 'usd-4', null, null, null),
('reaper-scoop', 'tool', 'Reaper Scoop', 'Scythe with a pumpkin knob', '/cosmetics/reaper-scoop.svg', 'unobtainable', 'sponsor', null, 'usd-10', null, null, null);
