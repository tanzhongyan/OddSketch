# Guest merge moves daily history: requirements

Owner decision 2026-12-02: a Guest who signs in to an existing player brings their daily game history, and with it their streak. This overrides app-shell-and-comfort Requirement 16.7, which kept them with the Guest.

## Glossary

- Player: the signed-in player receiving the merge (`input.playerId`).
- Guest_Date: a date on which the Guest has at least one `daily_submissions` row.
- Shared_Date: a Guest_Date on which the Player also has at least one `daily_submissions` row.

## Requirement 1: Daily rounds move with the merge

**User story:** As a Guest who signs in, I want my daily games and streak to come with me, so playing first never costs me my streak.

#### Acceptance criteria

1. IN the merge transaction, THE server SHALL set `player_id` to the Player on every Guest `daily_submissions` row whose date is not a Shared_Date.
2. ON a Shared_Date, THE server SHALL keep the Player's rows unchanged and SHALL leave all of the Guest's rows for that date with the Guest.
3. THE merge SHALL write no `daily_streak` (or any other) ledger row for the moved days; no streak bonus is back-dated. Ledger rows stay where they are, because the Guest's points already move as one `guest_merge` pair.
4. A second merge of the same Guest SHALL move nothing (already covered by `merged_into`).
5. THE route output SHALL stay `{ merged, points, items }`; the contract does not change.
6. Room results and equipped items SHALL stay as they are today.

## Spec text changes in `.kiro/specs/app-shell-and-comfort/`

- `requirements.md` 16.7 becomes: "IN the same transaction, THE server SHALL move the Guest's daily rounds to the player for every date on which the player has no round. On a date both played, THE server SHALL keep the player's rounds and leave the Guest's with the Guest. THE server SHALL write no ledger row for moved days, SHALL leave room results with the Guest, and SHALL change the player's equipped items in no way."
- `requirements.md` 16.14: replace "daily rounds left behind" with "daily rounds moved except on a date both played".
- `requirements.md` user story of Requirement 16: "my guest points and items" becomes "my guest points, items and daily streak".
- `design.md` "Guest merge" steps: insert after step 4 a new step "4b. Move daily rounds: update `player_id` to the player on the Guest's `daily_submissions` rows whose date is not among the player's own dates. Write no ledger row." Change the closing paragraph's first sentence to: "The Guest row stays because its append-only ledger rows, room results and any daily rounds on dates both played point to it."
- `tasks.md`: add after task 16 a new task "- [x] 16.1 (BE) Guest merge moves daily rounds" with Files, Proof and `_Requirements: 16.7, 16.14_`, ticked when done.

## Not doing

- No change to the client, the toasts, the contract, room results, or the ledger.
- No back-dated streak bonus.
