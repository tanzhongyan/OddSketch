# Ghost Rooms polish (requirements)

Owner reports (2026-12-03): leaving doesn't free the slot, room labels look odd, the fuse is too short, the exploding pumpkin looks ugly, and there are no valid-guess hints. Repro on 2026-12-04 found:

- An empty room stays listed as "0 of 8 · Host: Host" and counts toward the 20-room cap.
- After a guest left mid-match, the list said "2 of 8 · In a match", and the host still saw the leaver as "Drawing now".
- The "Open" status pill looks like a button.
- The fuse defaults to 30 s and shrinks 1 s per turn to a 6 s floor (`room-settings.ts:9-10`); turns showed about 23 s. Only a small number shows it burning.
- The pumpkin is about 110 px beside the canvas.
- Hints already exist ("Things that count").
- A joining player lands scrolled deep into a read-only wall of 60 categories.
- The host's name truncates to "Gho…".
- Every room page logs a CORS error from a check the app ignores (`browser-channels.ts:55`).

## Requirements

### RP1 Leaving and empty rooms

1. WHEN the last player leaves, or a room has 0 connected players for 30 s, THE room SHALL close and leave the lobby list at once.
2. A mid-match leave SHALL update the room list count and every client's roster within 1 s. If the leaver was drawing, the turn passes as when grace runs out (room-leave-now R1).
3. A two-context Playwright test SHALL prove both.

### RP2 Labels

1. Room cards SHALL show the status as a plain tag (not button-shaped), the host's display name (never "Host"), and the player count as "2/8 players".
2. Names SHALL not truncate below 12 characters at 390 px. Use two lines before an ellipsis.

### RP3 Fuse and pumpkin

1. Default fuse SHALL be 45 s, shrinking 2 s per turn to a 15 s floor. These are settings defaults only; hosts can still change them within today's bounds.
2. THE pumpkin SHALL be the centrepiece above or beside the canvas, at least 200 px on desktop and 140 px on mobile, with a visible fuse that burns down with the timer.
3. THE explosion SHALL be a short (under 900 ms), crisp burst: pumpkin chunks and a light flash, in brand tokens. No full-screen red. Reduced motion shows a simple pop.

### RP4 Lobby comfort

1. Players who aren't the host SHALL see the category pool collapsed to a one-line summary ("60 categories · View") and land at the top of the lobby.
2. Remove the failing cross-origin check, or make it same-origin, so the console stays clean.

### RP5 Proof

Before and after shots (390 and 1440 px), the RP1 Playwright test, and a recording of the pumpkin burst.
