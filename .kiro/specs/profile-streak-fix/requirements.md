# Profile streak fix: requirements

## Problem

`/profile` shows the streak as it was on the player's latest played date. A player whose last game was three days ago still sees, say, "5". The daily game itself counts a streak as alive only when it ends today or yesterday (UTC), see `src/features/daily-dig/streak.ts` `currentStreak`. The profile must agree with it.

## Glossary

- Latest_Date: the `date` of the newest row `daily.history` returns for the player.
- Today: `utcDate(now)` from `~/features/daily-dig` (plain UTC date, no grace hour, same as `currentStreak`).

## Requirement 1: Current streak on the profile

**User story:** As a player, I want the profile to show my streak as it stands now, so a streak I broke reads 0.

#### Acceptance criteria

1. WHEN the player has no daily history, THE profile port's `streak()` SHALL return 0 without calling `daily.summary`.
2. WHEN Latest_Date is Today or the day before Today, THE `streak()` SHALL return `daily.summary({ date: Latest_Date }).streak`.
3. WHEN Latest_Date is two or more days before Today, THE `streak()` SHALL return 0 without calling `daily.summary`.
4. THE port SHALL take its clock as an optional argument defaulting to the system clock, so tests can fix Today.

## Spec text changes

- `.kiro/specs/shop-and-profile/requirements.md` Requirement 6 criterion 2 becomes: "THE page SHALL show the balance and the current streak: the streak of the latest played date when that date is today or yesterday (UTC), otherwise 0."
- Same file, Open questions row P1, the "Default used here" cell becomes: "`daily.summary` of the latest played date when it is today or yesterday (UTC), else 0; the port hides the change."

## Not doing

- No server or contract change. `daily.summary` keeps its meaning (streak as of a date).
- The fixture port in `src/features/shop/fixtures.ts` is not changed.
