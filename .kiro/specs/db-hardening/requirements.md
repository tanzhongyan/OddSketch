# Requirements: db-hardening (review findings F7, F8)

## Introduction

Two database integrity gaps from the platform review (`review-platform-1-7.md` F7, F8). Both are closed in the database, so no caller can bypass them.

## Glossary

- **Append_Only_Ledger**: `points_ledger`, `admin_audit`, `power_up_ledger`. Migrations 0002, 0005 and 0008 already reject row UPDATE and DELETE.
- **Vote**: a row in `votes` with `campaign_id`, `ad_low_id`, `ad_high_id`.

## Requirement 1: no wipe of an Append_Only_Ledger (F7)

**User story:** As the owner, I want a ledger wipe refused, so that points, audit and power-up history cannot vanish in one statement.

1. WHEN a `TRUNCATE` is run on an Append_Only_Ledger, THE database SHALL refuse it with an error that names the table.
2. THE existing row-level UPDATE and DELETE rules SHALL stay as they are.
3. Out of scope: a table owner who disables the triggers. That needs separate database roles.

## Requirement 2: a Vote's ads belong to its campaign (F8)

**User story:** As the owner, I want a vote between ads of another campaign refused, so that rankings cannot be skewed across campaigns.

1. WHEN a Vote is inserted or updated whose `ad_low_id` or `ad_high_id` names an ad of a different campaign than `campaign_id`, THE database SHALL refuse it.
2. WHEN an ad is deleted, its votes SHALL still be deleted with it, as today (`on delete cascade`).
3. Existing checks (`votes_pair_ordered`, `votes_winner_in_pair`, `votes_winner_side_values`, `votes_voter_pair_uniq`) SHALL stay.
