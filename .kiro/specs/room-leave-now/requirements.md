# Ghost Rooms: "Leave room" frees the seat at once (requirements)

Problem: "Leave room" (src/features/ghost-rooms/components/room-screen.tsx:186) is only a link to /rooms. Leaving closes the socket, and the room treats that like a dropped phone: mid-match, userGone starts a 20 s grace (RECONNECT_GRACE_MS, packages/shared/contract/rates.ts:26) and present() still counts the player, so the seat and the room list count stay taken for 20 s.

## R1 An agreed leave

1. Clicking "Leave room" SHALL send a `leave` message to the room before the socket closes, then go to /rooms as today.
2. On `leave` mid-match the room SHALL mark the player out at once (as when grace runs out): no grace timer, not counted by present(), host handed over if they were host, presence and lobby card updated, end of match checked.
3. On `leave` in the lobby the player SHALL be removed at once (same as today's lobby drop).
4. If the leaving player holds the pumpkin (draws), the turn SHALL go on as it does when the holder's grace runs out. No new turn rule.
5. A player who left SHALL be able to join again later like any new joiner (not kicked; not on the kicked list).
6. Other sockets of the same user (a 2nd tab) SHALL also be closed, so a leave means the user is gone.

## R2 Accidental drops keep 20 s

1. Socket close with no `leave` (network drop, lock screen, tab close, app switch) SHALL keep today's 20 s grace. RECONNECT_GRACE_MS stays 20000.
2. Browser back and tab close do NOT send `leave` in this fix.

## Not doing

- Changing the 20 s value, the turn rules, or the room list UI.
- A leave confirm dialog.
