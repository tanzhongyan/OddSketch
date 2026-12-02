# Implementation Plan: Match Results Without Guests

**Goal:** Store only Linked_Players in `match_results.standings` and keep a Guest winner in `winner_id`.

**Spec:** `.kiro/specs/room-results-guests/requirements.md` and `design.md`.

## Global Constraints

- Files that may change: this spec folder, `src/features/ghost-rooms/server/credit.ts`, `src/features/ghost-rooms/server/match-result.db.test.ts`, one cross-reference line in `ghost-rooms/requirements.md`, one line in `TRACKER.md`.
- No schema change, no migration, no client change.
- Test first: write the test and run it red before the change.
- Db tests: `bun run test --project=db src/features/ghost-rooms/server/match-result.db.test.ts`.
- Commits: explicit paths, never `git add -A`.

## Tasks

- [x] 1. Write the failing DB tests (requirements 1.1 to 1.4, 2.1, 2.2)
  - [x] 1.1 Guest winner with two Linked_Players: `winner_id` is the Guest, Stored_Standings holds only the Linked_Players, credits unchanged.
  - [x] 1.2 One Linked_Player and two Guests: only the Linked_Player is stored, the match still pays.
  - [x] 1.3 Only Guests: empty Stored_Standings, Guest winner kept, no credit.
  - [x] 1.4 Update the existing expectation that listed a Guest in the stored standings.
  - [x] 1.5 Run them and see them fail.

- [x] 2. Filter Guests out of the stored standings in `recordMatchResult` (requirements 1.1, 1.5, 1.6)
  - [x] 2.1 Build `storedStandings` from the standings with `linked: true`.
  - [x] 2.2 Run the db tests of `src/features/ghost-rooms/server` and see them pass.

- [x] 3. Cross-reference and tracker
  - [x] 3.1 One line under ghost-rooms Requirement 15 pointing to this spec.
  - [x] 3.2 One line in `TRACKER.md` marking R5.5 decided.
