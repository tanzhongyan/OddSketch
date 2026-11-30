# Requirements Document

## Introduction

The admin console is a small set of read-mostly screens for approved staff. Staff read and analyse feedback, player behaviour, ad and sponsor revenue, ad requests, the cosmetics catalogue and prompt classes. The few write actions are moderation of ads, campaign steps and prompt class overrides. The console has no screen that creates admins, edits the catalogue, or issues refunds.

Who may enter, and how the area stays hidden, is in [admin-access](../admin-access/requirements.md). Every procedure here uses the `adminProcedure` or `superAdminProcedure` defined there.

Related specs: [recognition-and-confirm](../recognition-and-confirm/requirements.md) (Class pool and outcomes), [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (catalogue data), [payments-provider-port](../payments-provider-port/requirements.md) (Orders and reconciliation), [feature-flags](../feature-flags/requirements.md) (flag view), [ad-bounties](../ad-bounties/requirements.md) (campaigns and ads), [fe-be-contract](../fe-be-contract/requirements.md) (ownership: Weishen builds the routers, Zhong Yan builds the screens).

## Glossary

- **Console**: The pages under `src/app/admin/` and the feature `src/features/admin/`.
- **Staff**: A user with the `staff` or `super_admin` role.
- **Super_Admin**: A user with the `super_admin` role.
- **Date_Range**: A start and end date, at most 90 days apart, defaulting to the last 30 days.
- **Page**: One result page of at most 50 rows, read with a cursor.
- **Class_Pool**: The `class_pool` table and the `class_outcomes_daily` counts, as defined in recognition-and-confirm.

## Requirements

### Requirement 1: Shell and common rules

**User Story:** As staff, I want one consistent console, so that I can find data quickly.

#### Acceptance Criteria

1. THE Console SHALL show a navigation with the views in this spec, and SHALL show the Super_Admin views only to a Super_Admin.
2. THE Console SHALL use the primitives in `src/shared/components/ui/` and the brand tokens, and SHALL pass the axe check at 375 px and 1280 px.
3. EVERY Console list SHALL be paginated by cursor at 50 rows per Page, and every Console query SHALL be bounded by a Date_Range where it reads time-based data.
4. WHEN a view has no data, THE Console SHALL show an empty state and not an error.
5. THE Console SHALL read all data through admin procedures and SHALL import no `~/server/**` module in client code.
6. THE Console SHALL show money in integer minor units formatted with the currency code.

### Requirement 2: Feedback

**User Story:** As staff, I want to read and analyse player feedback, so that I can see what to fix.

#### Acceptance Criteria

1. THE Feedback view SHALL list submissions from `src/features/feedback/` with date, page, message and, when linked, the sender's handle.
2. THE Feedback view SHALL filter by Date_Range and by page, and SHALL search the message text.
3. THE Feedback view SHALL show counts per day and per page for the Date_Range.
4. WHEN staff open the sender of a feedback item, THE server SHALL write an Admin_Audit row.
5. THE Feedback view SHALL be read-only.

### Requirement 3: User behaviour

**User Story:** As staff, I want the north-star numbers, so that I can judge the game against the kill criteria.

#### Acceptance Criteria

1. THE Behaviour view SHALL show per day: daily diggers (unique players with a ranked daily submission), room matches started, and ad votes cast.
2. THE Behaviour view SHALL show the share rate: share-card copies divided by daily submissions, per day.
3. THE Behaviour view SHALL show the activation rate: first-time players who reach their first dig result divided by first-time players.
4. THE Behaviour view SHALL compute its numbers from database counts and the analytics taxonomy events stored by the app, and SHALL show a "no data" state for a series with no rows.
5. THE Behaviour view SHALL show the top 20 daily labels by count for a chosen date.
6. THE Behaviour view SHALL be read-only.

### Requirement 4: Revenue

**User Story:** As staff, I want to see what the project earns, so that I can judge sponsorship and the billboard.

#### Acceptance Criteria

1. THE Revenue view SHALL show per month the paid Orders, refunded Orders and disputed Orders, with amounts in integer minor units, grouped by Sponsor_Tier.
2. THE Revenue view SHALL show per campaign and per day the billboard impressions and House_Card views.
3. THE Revenue view SHALL show net revenue as paid minus refunded, per month.
4. THE Revenue view SHALL be read-only and SHALL hold no refund action.

### Requirement 5: Ad requests and moderation

**User Story:** As staff, I want to review ad entries and campaign briefs, so that only safe ads reach the billboard.

#### Acceptance Criteria

1. THE Ad requests view SHALL list campaigns and ad entries by status with the campaign brief, the drawing preview and the report count.
2. THE Ad requests view SHALL offer `approveAd`, `rejectAd`, `hideAd` and `advanceCampaign` from the platform route list, and nothing else.
3. WHEN staff use one of those actions, THE server SHALL apply it in a transaction with an Admin_Audit row.
4. WHEN an ad has 3 or more reports, THE Ad requests view SHALL list it at the top as hidden pending review.
5. THE `advanceCampaign` action SHALL be limited to a Super_Admin.

### Requirement 6: Cosmetics catalogue

**User Story:** As staff, I want to see the catalogue and how it sells, so that I can spot a broken price or a sold-out item.

#### Acceptance Criteria

1. THE Cosmetics view SHALL list every Cosmetic with its image, kind, point price or Sponsor_Tier, stock left, units owned and units revoked.
2. THE Cosmetics view SHALL show per Cosmetic the points spent in the Date_Range.
3. THE Cosmetics view SHALL be read-only; THE Catalogue SHALL change only through the seed script (sponsor-and-cosmetics Requirement 1.3).
4. THE Cosmetics view SHALL flag a Cosmetic with stock zero.

### Requirement 7: Super_Admin views

**User Story:** As the owner, I want a few extra views for myself, so that I can check payments, flags and who did what.

#### Acceptance Criteria

1. THE Payments view SHALL list Orders whose provider status and stored status disagree, as set by the reconcile job, and Orders pending for more than 1 hour.
2. THE Flags view SHALL show each flag's value and Safe_Default, read-only (feature-flags Requirement 3.1).
3. THE Audit view SHALL list Admin_Audit rows by Date_Range, actor and action.
4. THE Allowlist view SHALL list the admin user ids and roles read-only, and SHALL state that changes go through the Allowlist_CLI.
5. THE server SHALL restrict these four views to a Super_Admin with `superAdminProcedure`.

### Requirement 8: Prompt classes

**User Story:** As staff, I want to see how each prompt class performs and override it, so that unfair or broken classes leave the pool.

#### Acceptance Criteria

1. THE Prompt classes view SHALL list every class with its attempts, confirmed, timed-out and rejected counts, success rate and status (`active`, `promoted`, `demoted` or `retired`) for the last 30 days.
2. THE Prompt classes view SHALL show whether a class is pinned and, when set, the override reason and the staff member who set it.
3. WHEN staff pin, retire, restore or reset a class, THE server SHALL update `class_pool`, set `pinned`, `override_by` and `override_reason` as the action requires, and write an Admin_Audit row in the same transaction.
4. THE `pin` action SHALL keep the class at its current status and exclude it from the nightly recompute; `retire` SHALL set status `retired` and pin it; `restore` SHALL set status `active` and pin it; `reset` SHALL clear the pin and let the nightly job recompute the status.
5. WHEN staff add a class, THE server SHALL accept it only if its label is in the pretrained model's label list, and SHALL reject any other label.
6. THE server SHALL never let a staff action retire a class in `FALLBACK_CLASSES`.
7. THE Prompt classes view SHALL filter by status and category and SHALL be usable by Staff and Super_Admin.

## Open questions

1. Should behaviour data also come from PostHog? Recommended default: no; use database counts so the console works with PostHog unset.
2. Should staff export CSV? Recommended default: no.
3. Does the Revenue view need campaign fees from brands? Recommended default: no; there is no brand payment path in this scope.
