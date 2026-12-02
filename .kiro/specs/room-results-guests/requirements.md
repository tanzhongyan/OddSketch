# Requirements Document

## Introduction

When a Ghost Rooms match ends, the Room_DO posts the result to the server (ghost-rooms Requirement 15). This spec decides what the stored `match_results` row holds when some players are Guests. The owner decided (room-settings-and-rules R5.5, 2026-12-02): drop Guests from the scoreboard, but keep a Guest winner in the winner field.

This spec changes storage only. The credit rules of ghost-rooms 15.3 to 15.8, idempotency and the `{ recorded, credited }` answer stay as they are.

Linked specs:

- [ghost-rooms](../ghost-rooms/requirements.md): Requirement 15 owns the result write and the credit rules.
- [room-realtime-do](../room-realtime-do/requirements.md): Requirement 6 owns the server-only route the Room_DO calls.
- [room-settings-and-rules](../room-settings-and-rules/requirements.md): R5.5 raised the question.

## Glossary

- **Guest**: A player on a Supabase anonymous user, with no linked provider. A standing carries `linked: false`.
- **Linked_Player**: A player with a linked provider. A standing carries `linked: true`.
- **Stored_Standings**: The `standings` column of a `match_results` row.
- **Result_Route**: The server-only route that calls `recordMatchResult`.

## Requirements

### Requirement 1: What the stored row holds

**User Story:** As the owner, I want the results table to list only players with an account, so that no Guest identity is kept in the scoreboard.

#### Acceptance Criteria

1. WHEN the Result_Route stores a match, THE server SHALL put only Linked_Players in the Stored_Standings and SHALL remove every Guest entry before the insert, whatever the Room_DO sent.
2. THE server SHALL store `winner_id` as the actual winner of the match, also when that winner is a Guest.
3. WHEN the winner is a Guest, THE server SHALL still store the `match_results` row, with no change to the schema and no skipped row.
4. WHEN every player of a match is a Guest, THE server SHALL store the row with an empty Stored_Standings and the Guest winner in `winner_id`.
5. THE server SHALL keep the order and the values of the remaining entries unchanged, including each `placement` the Room_DO sent, so a gap in the placements marks a removed Guest.
6. THE server SHALL decide whether a player is a Guest from the `linked` flag of the standing, as it does for credit.

### Requirement 2: What stays as it is

**User Story:** As a player, I want points and replays to behave as before, so that this change moves no points.

#### Acceptance Criteria

1. THE credit rules of ghost-rooms 15.3 to 15.8 SHALL not change: a Guest gets no credit, and a Linked_Player gets the credit those criteria set, including when the winner is a Guest (the winner bonus then goes to nobody).
2. THE rule of 15.4 that a match needs at least 3 players on distinct user ids SHALL count the players of the match as the Room_DO sent them, Guests included, as it does today. Removing Guests from the Stored_Standings SHALL not change whether a match pays.
3. THE route SHALL stay idempotent on the match id: a repeat creates nothing new and credits nothing twice.
4. THE route SHALL return `{ recorded, credited }` as ghost-rooms 15.8 sets, and `credited` SHALL list only players the ledger credited.
5. THE server SHALL keep filling each stored handle from the player's row, falling back to `Player` (ghost-rooms 15.10).
6. THE server SHALL keep the `players` row of a Guest winner, because `winner_id` references it.

## Open questions

None.
