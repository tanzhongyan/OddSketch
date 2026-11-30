# Requirements Document

## Introduction

The admin console is a small set of read-mostly screens for approved staff. Staff read and analyse feedback, player behaviour, sponsor revenue, Doodle Requests, the cosmetics catalogue and theme fail rates. The few write actions are creating a Request, moderation of Request drawings and Request steps. The console has no screen that creates admins, edits the catalogue, or issues refunds.

Who may enter, and how the area stays hidden, is in [admin-access](../admin-access/requirements.md). Every procedure here uses the `adminProcedure` or `superAdminProcedure` defined there.

Related specs: [daily-dig](../daily-dig/requirements.md) (stored rounds and the fail-rate query), [recognition-and-confirm](../recognition-and-confirm/requirements.md) (fixed prompt data), [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (catalogue data), [payments-provider-port](../payments-provider-port/requirements.md) (Orders and reconciliation), [feature-flags](../feature-flags/requirements.md) (flag view), [ad-bounties](../ad-bounties/requirements.md) (Doodle Requests and their drawings; the spec folder keeps its id), [fe-be-contract](../fe-be-contract/requirements.md) (ownership: Weishen builds the routers, Zhong Yan builds the screens).

## Glossary

- **Console**: The pages under `src/app/admin/` and the feature `src/features/admin/`.
- **Staff**: A user with the `staff` or `super_admin` role.
- **Super_Admin**: A user with the `super_admin` role.
- **Request**: A Doodle Request: a description, an optional reference picture, an optional requester name and link, a reward cosmetic, dates and slots, stored in `campaigns` (decision S58).
- **Date_Range**: A start and end date, at most 90 days apart, defaulting to the last 30 days.
- **Page**: One result page of at most 50 rows, read with a cursor.
- **Fail_Round**: A stored daily round with a depth of 0 m, whether its label is null (timeout or "none of these") or set but not valid.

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

1. THE Behaviour view SHALL show per day: daily diggers (unique players with a ranked daily round), room matches started, and ad votes cast.
2. THE Behaviour view SHALL show the share rate: share-card copies divided by daily diggers, per day.
3. THE Behaviour view SHALL show the activation rate: first-time players who reach their first dig result divided by first-time players.
4. THE Behaviour view SHALL compute its numbers from database counts and the analytics taxonomy events stored by the app, and SHALL show a "no data" state for a series with no rows.
5. THE Behaviour view SHALL show the top 20 daily labels by count for a chosen date and round.
6. THE Behaviour view SHALL be read-only.

### Requirement 4: Revenue

**User Story:** As staff, I want to see what the project earns, so that I can judge sponsorship and the billboard.

#### Acceptance Criteria

1. THE Revenue view SHALL show per month the paid Orders, refunded Orders and disputed Orders, with amounts in integer minor units, grouped by Sponsor_Tier.
2. THE Revenue view SHALL show per Request and per day the billboard impressions and House_Card views.
3. THE Revenue view SHALL show net revenue as paid minus refunded, per month.
4. THE Revenue view SHALL be read-only and SHALL hold no refund action.

### Requirement 5: Doodle Requests and moderation

**User Story:** As staff, I want to create Requests and review their drawings, so that players get clear Requests and only safe drawings reach the billboard.

#### Acceptance Criteria

1. THE Requests view SHALL list Requests and their drawing entries by status with the description, the requester name, a thumbnail of the reference picture when there is one, the drawing preview and the report count.
2. THE Requests view SHALL offer `seedCampaign` (the request form), `approveAd`, `rejectAd`, `hideAd` and `advanceCampaign` from the platform route list, and nothing else.
3. WHEN staff use one of those actions, THE server SHALL apply it in a transaction with an Admin_Audit row.
4. WHEN a drawing has 3 or more reports, THE Requests view SHALL list it at the top as hidden pending review.
5. THE `advanceCampaign` action SHALL be limited to a Super_Admin.
6. THE request form SHALL hold these fields: description (required, with a live count against `REQUEST_DESCRIPTION_MAX_CHARS`, default 140), requester name (optional), requester link (optional, enabled only when a requester name is entered), reference picture file (optional) with its alt text (required when a file is chosen), reward cosmetic (a choice from the catalogue), draw start, draw end, voting end and slots (1 to 12).
7. WHEN staff choose a reference picture file, THE request form SHALL accept PNG, JPEG or WebP only, within `REFERENCE_IMAGE_MAX_BYTES` and `REFERENCE_IMAGE_MAX_SIDE_PX`, show a preview of how it appears beside the canvas, and send it to `seedCampaign` as base64.
8. IF `seedCampaign` rejects a field, THEN THE request form SHALL show the server message beside that field, including `That picture was flagged by moderation`, and SHALL keep every other entered value.
9. WHEN `seedCampaign` succeeds, THE Requests view SHALL show the new Request in `draft` with its Admin_Audit row.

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

### Requirement 8: Theme fail rates

**User Story:** As staff, I want to see how often each theme and class ends in a fail round, so that I can spot a theme that feels unfair and ask the team to rework it in the next tier pipeline run.

#### Acceptance Criteria

1. THE Theme fail rates view SHALL list every theme that appears in stored daily rounds of the Date_Range with its rounds played, Fail_Rounds, fail rate, and the share of rounds with a null label.
2. THE Theme fail rates view SHALL expand a theme into its classes with the rounds that confirmed each class, using a count query over the stored round rows.
3. THE Theme fail rates view SHALL compute its numbers from the stored daily round rows with the fail-rate query of daily-dig Requirement 8.8, and SHALL use no counter table.
4. THE Theme fail rates view SHALL filter by Date_Range and by mood and SHALL sort by fail rate.
5. THE Theme fail rates view SHALL be read-only: it SHALL hold no pin, retire, restore, reset or add action, because the themes, classes and tiers are fixed data changed only by a pull request.
6. THE Theme fail rates view SHALL show a "no data" state for a theme with fewer than 30 rounds in the Date_Range, and SHALL not show a rate for it.
7. THE view SHALL be usable by Staff and Super_Admin.

## Open questions

1. Should behaviour data also come from PostHog? Recommended default: no; use database counts so the console works with PostHog unset.
2. Should staff export CSV? Recommended default: no.
3. Does the Revenue view need Request fees from brands? Recommended default: no; there is no brand payment path in this scope.
