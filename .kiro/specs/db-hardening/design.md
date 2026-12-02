# Design: db-hardening

## F7: statement-level truncate trigger

One custom Drizzle migration (`bunx drizzle-kit generate --custom --name=append_only_no_truncate`). For each Append_Only_Ledger it adds a `before truncate ... for each statement` trigger that calls the table's existing reject function from 0002, 0005 or 0008. The function only raises an exception, so it works for a statement trigger too. Names: `points_ledger_no_truncate`, `admin_audit_no_truncate`, `power_up_ledger_no_truncate`.

Correction: `admin_audit` gets its own truncate function, `admin_audit_reject_truncate()`, which raises `admin_audit is append-only`, because `admin_audit_reject_change()` in 0005 only raises on UPDATE or on rows under 365 days old, and a statement trigger has no `OLD` row, so it let TRUNCATE through. 0005 is unchanged.

Note: tests or scripts that clean these tables with `TRUNCATE` will now fail. Any such cleanup must use another method, or the table must be left out of it. Retention deletes nothing from these tables (it is row-level delete, which is already refused).

## F8: composite foreign keys

In `src/server/db/schema.ts`:

- `ad_entries` gets `unique("ad_entries_id_campaign_uniq").on(t.id, t.campaignId)`.
- `votes` gets two composite foreign keys, `votes_ad_low_campaign_fk` (`ad_low_id`, `campaign_id`) and `votes_ad_high_campaign_fk` (`ad_high_id`, `campaign_id`), each referencing `ad_entries(id, campaign_id)` with `onDelete("cascade")`.
- The existing single-column foreign keys stay.

`bun run db:generate` writes the migration. The migration drift gate (`src/server/db/migrations.test.ts`) must stay green.

## Testing

- New `src/server/db/append-only-truncate.db.test.ts`: for each of the three tables, `truncate` is rejected and the rows remain.
- `src/features/ad-bounties/server/votes.db.test.ts`: a vote under campaign A with an ad of campaign B is rejected (Postgres 23503), and a vote within one campaign still works.
- Small change: tests only, no full code review.
