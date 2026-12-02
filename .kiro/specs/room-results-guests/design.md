# Design: Match Results Without Guests

Requirements: `.kiro/specs/room-results-guests/requirements.md`. Numbers like 1.2 refer to it. `GRS` means `src/features/ghost-rooms/server`.

## Approaches

### Where Guests are removed

| Approach                                                      | Trade-off                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| A. The Room_DO sends only Linked_Players                      | Needs a Worker change, and a bad or old client of the route could still send Guests              |
| B. A database trigger strips Guests from the column           | Hidden logic, and a second place that must know the `linked` rule                                |
| C. `recordMatchResult` filters on `linked` before the insert  | One place, covered by the DB test, holds whatever the Room_DO sends (1.1). **Chosen**            |

### Guests and the 3-player rule

Credit needs 3 distinct players. Today the count uses every standing, Guests included. The owner's decision names only the stored scoreboard, so the count stays as it is (2.2). Only the stored column loses the Guests. The count and the credit loop keep reading `body.standings`.

## Change

One edit in `GRS/credit.ts`, inside `recordMatchResult`: `storedStandings` is built from `body.standings.filter((s) => s.linked)`. Nothing else moves.

- `winnerId` is read from the body and written as is (1.2). The `ensureIds` step already creates the `players` row of a Guest winner, so the foreign key holds (2.6).
- The handle lookup and the row locks still use every standing id, so lock order is unchanged.
- The idempotent insert, the `rooms.lastActivityAt` touch, the 3-player check and the credit loop are untouched (2.1 to 2.4).

## Data

No schema change and no migration. Existing rows keep their Guest entries; the 30-day retention removes them. No backfill is planned.

## Tests

All in `GRS/match-result.db.test.ts`, on the Postgres of the test database:

- Guest winner with two Linked_Players: row stored, `winner_id` is the Guest, Stored_Standings lists only the two Linked_Players, credits as before (1.1, 1.2, 1.3, 2.1).
- One Linked_Player and two Guests: Stored_Standings holds the one Linked_Player, the match still pays (1.1, 2.2).
- Only Guests: empty Stored_Standings, Guest winner kept, nothing credited (1.4).
- The existing tests for idempotency, the daily cap and the credit amounts stay green (2.3, 2.4).
