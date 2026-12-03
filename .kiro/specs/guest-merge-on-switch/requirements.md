# Guest points move on "Switch to that player" (requirements)

Problem: on the live site the header's sign-in settle uses `unservedMerge` (src/features/account/components/account-menu.tsx:32), which always throws. The server route account.mergeGuest exists and is tested (src/features/auth/server/merge-guest.ts, 25aa748), but nothing calls it, so a guest who switches to an existing Google player keeps nothing. The conflict card also says "Your guest dig history stays behind", which stopped being true in 25aa748.

## R1 Merge runs on the live site

1. After "Switch to that player" and a Google return, the app SHALL call account.mergeGuest once with the kept guest token.
2. After an email log-in with a kept guest token (afterEmailSignIn), the same call SHALL run.
3. On success the toast says the guest points and items came along (existing text). On any failure, the existing "stayed behind" toast shows. No new UI.
4. Local fixture runs keep fixtureMerge (including ?merge=failed).
5. The call SHALL run at most once per return (settleOnce stays the guard).

## R2 Card text matches what moves

1. The conflict card text SHALL say what really moves: points, items and digs, except days the player already dug.
   New text: "Your guest points, items and digs move to that player. Days that player already dug keep their own dig."
2. No other text or element on the card changes.

## Not doing

- The "logged out after Google" report: cause not known yet (waiting on which link the friend landed on). Separate spec.
- Server merge logic: unchanged.
