-- Moves the three launch sponsor items off the old SGD tiers. Idempotent: rows already on USD are untouched.
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-2' WHERE "id" = 'gold-sticker-pack' AND "sponsor_tier" = 'sgd-5';--> statement-breakpoint
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-4' WHERE "id" = 'goldie' AND "sponsor_tier" = 'sgd-15';--> statement-breakpoint
UPDATE "cosmetics" SET "sponsor_tier" = 'usd-10' WHERE "id" = 'golden-spoon' AND "sponsor_tier" = 'sgd-50';
