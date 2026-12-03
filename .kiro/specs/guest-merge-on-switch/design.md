# Design

- account-menu.tsx: replace `unservedMerge` with a `useMergeGuest()` that calls `client.account.mergeGuest.mutate({ guestToken })` through `useTRPCClient()` from `~/trpc/react` (same pattern as src/features/ad-bounties/hooks/use-requests-port.ts) and returns its { merged, points, items }. `fixtures ? fixtureMerge : liveMerge`. Keep the useMemo deps right so `settle` is stable (settleOnce runs once per page load).
- Remove the stale "not served yet" comment and the unservedMerge stub (code only, no UI).
- The tRPC call must carry the NEW (Google) session token: it runs after settleAuthReturn reads the return, when the browser client already holds the Google session. The guest token goes only in the input.
- link-cta.tsx:64: new text from R2.
- Env note for the final report: account.mergeGuest deletes the guest through the Supabase admin client, so Vercel needs the service role key set (check the env name in src/server/auth/supabase-admin.ts).
