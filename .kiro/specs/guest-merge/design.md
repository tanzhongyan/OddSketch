# Guest merge moves daily history: design

## Code (`src/features/auth/server/merge-guest.ts`)

Inside the existing transaction, after the `adEntries` move and before `merged_into` is set:

```ts
const datesPlayedByPlayer = tx
  .select({ date: dailySubmissions.date })
  .from(dailySubmissions)
  .where(eq(dailySubmissions.playerId, input.playerId));
await tx
  .update(dailySubmissions)
  .set({ playerId: input.playerId })
  .where(
    and(
      eq(dailySubmissions.playerId, guestId),
      notInArray(dailySubmissions.date, datesPlayedByPlayer),
    ),
  );
```

Why this is safe:

- The unique key is `(player_id, date, round)`. Whole Shared_Dates are excluded, so no moved row can collide.
- Both `players` rows are already locked `for update`. `submitDaily` locks the player row before inserting (`service.ts` around line 404), so a daily submit by either account waits for the merge.
- The streak, history, days played and best depth are all read from `daily_submissions` by player, so they follow the rows with no other change.
- Per-date aggregates (others-drew distribution) count rows, not owners, so they do not change.
- Update the doc comment above `mergeGuest` to say it also moves daily rounds.

## Tests (`src/features/auth/server/merge-guest.db.test.ts`)

Add a helper that inserts `daily_submissions` rows for a player on given dates (round 1, valid, a confidence), with the needed `daily_prompts` rows if the FK requires them.

- Replace "leaves the guest's daily rounds and ledger history with the guest" by two tests:
  - "moves the guest's daily rounds on dates the player did not play": Guest plays D1, D2; Player plays D3. After merge the Player has D1, D2, D3 and the Guest has none. Ledger rows with reason `daily` stay on the Guest.
  - "keeps the player's rounds on a date both played": Guest plays D1 (rounds 1 and 2), Player plays D1 (round 1). After merge the Player's D1 rows are exactly its own, and the Guest still holds both D1 rows.
- "writes no daily_streak row": Guest has a 6-day run ending yesterday, Player has today. After merge no new `daily_streak` ledger row exists for the Player.
- Property P10 (fast-check, `numRuns` small like P9): for random subsets G and P of 10 dates, after merge the Player's dates equal G union P, and the Guest keeps exactly the dates in G intersect P.
- The existing P9 and racing-call tests stay green unchanged.
- Clean up every inserted row in `finally`, like the existing campaign test.

## From guest-merge-on-switch

- account-menu.tsx: replace `unservedMerge` with a `useMergeGuest()` that calls `client.account.mergeGuest.mutate({ guestToken })` through `useTRPCClient()` from `~/trpc/react` (same pattern as src/features/ad-bounties/hooks/use-requests-port.ts) and returns its { merged, points, items }. `fixtures ? fixtureMerge : liveMerge`. Keep the useMemo deps right so `settle` is stable (settleOnce runs once per page load).
- Remove the stale "not served yet" comment and the unservedMerge stub (code only, no UI).
- The tRPC call must carry the NEW (Google) session token: it runs after settleAuthReturn reads the return, when the browser client already holds the Google session. The guest token goes only in the input.
- link-cta.tsx:64: new text from R2.
- Env note for the final report: account.mergeGuest deletes the guest through the Supabase admin client, so Vercel needs the service role key set (check the env name in src/server/auth/supabase-admin.ts).
