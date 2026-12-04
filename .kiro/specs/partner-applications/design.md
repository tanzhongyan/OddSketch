# Partner page and applications (design)

## Slice

New feature `src/features/partners/` modelled on `src/features/feedback/`: `schemas.ts` (zod input and status enum), `copy.ts` (page copy and examples), `components/` (partner page sections, application form), `server/router.ts` (tRPC `partners.apply` public, `partners.list` / `partners.update` admin), `index.ts`. The page lives at `src/app/partner/page.tsx`; the admin screen at `src/app/admin/partners/`.

## Data

Table `partner_applications`: `id` uuid, `brand` text, `contact_name` text, `email` text, `website` text null, `idea` text, `timing` enum, `status` enum default `new`, `admin_note` text null, `handled_by` uuid null, `created_at`, `updated_at`. Indexes on `(status, created_at desc)` and `(lower(email), brand, created_at)` for the repeat check. Run `make db-generate`; additive migration only.

Not tenant-scoped: submissions are public and only staff read them through `adminProcedure`.

## Reuse

- Rate limit: the existing limiter in `src/server` (same as feedback), keyed by IP.
- Flags: add `partner_form` to the flag registry used by `currentFlags`.
- Audit: the existing admin audit writer.
- Retention: add a step to the retention cron in `src/server/retention.ts`.
- Request prefill: link to the admin Request form with query params it already accepts, or add parsing for `brand`, `website` and `idea`.
- Advertiser card and section in `src/features/ad-bounties` point to `/partner`; `/sponsor` drops `AdvertiserSection`.

## UI

Brand-facing copy may use "brand", "ad" and "sponsor" (S58 limits only player-facing home and Draw copy). Primitives from `src/shared/components/ui/`, tokens only.
