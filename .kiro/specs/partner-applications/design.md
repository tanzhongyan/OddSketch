# Partner page and applications (design)

## Slice

New feature `src/features/partners/` modelled on `src/features/feedback/`: `schemas.ts` (zod input and status enum), `copy.ts` (page copy and examples), `components/` (partner page sections, application form), `server/router.ts` (tRPC `partners.submit`, public; tRPC reserves `apply`). Staff routes `admin.partners.list` / `admin.partners.update` live in `src/features/admin/server/partners.ts`, because only `admin.*` routes may use an admin level, `index.ts`. The page lives at `src/app/partner/page.tsx`; the admin screen at `src/app/admin/partners/`.

## Data

Table `partner_applications`: `id` uuid, `brand` text, `contact_name` text, `email` text, `website` text null, `idea` text, `timing` enum, `status` enum default `new`, `admin_note` text null, `handled_by` uuid null, `created_at`, `updated_at`. Indexes on `(status, created_at desc)` and `(lower(email), brand, created_at)` for the repeat check. Run `make db-generate`; additive migration only.

Not tenant-scoped: submissions are public and only staff read them through `adminProcedure`.

## Reuse

- Rate limit: the existing limiter in `src/server` (same as feedback), keyed by IP.
- Flags: add `partner_form` (safe default on) to the flag registry used by `currentFlags`. A Super_Admin flips any flag on `/admin/flags` through `admin.flags.set`; the value is stored in `flag_settings`, audited as `flag.set`, and wins over Global Config but not over `FEATURE_FLAGS_OVERRIDE`.
- Audit: the existing admin audit writer.
- Retention: add a step to the retention cron in `src/server/retention.ts`.
- Request prefill: `/admin/requests/new` reads `brand`, `website` and `idea` from its query.
- The advertiser card in `src/features/ad-bounties` points to `/partner`. `/sponsor` drops `AdvertiserSection`, which had no other use and is deleted.

## UI

Brand-facing copy may use "brand", "ad" and "sponsor" (S58 limits only player-facing home and Draw copy). Primitives from `src/shared/components/ui/`, tokens only.
