# Requirements: One clear Create room button, and a real Quick join

Agreed with WeiShen on 2026-12-03, from his screenshot `/Users/sklo/.kiro/crew/uploads/87ca5d432bcd41af9601db7509000ecf_pasted-image-20261203-163635448.png`.

## Introduction

On the home hill, with no public room live, the "For sale: Build a room" sign, the Create room plank and the Quick join button all link to `/rooms`. The sign and the plank look the same, so the player sees two Create room buttons, and Quick join does not join anything. This replaces app-shell-and-comfort requirement "The sign links to Create room" (requirements.md line 208).

## Requirements

### B1. The "For sale" notice is removed

1. The empty plot SHALL show only its fence. The "For sale" notice and its "Empty plot" text are removed; no notice replaces them.
2. Create room SHALL be the only Create room control in the Ghost Rooms zone.

### B2. Quick join joins

1. Quick join SHALL take the player to the first public room whose state is `open` in `sortRoomCards` order (most players first): `/rooms/<code>`.
2. With no open room (none live, all full or mid-match, the list still loading, or the list failed), Quick join SHALL go where Create room goes (`/rooms`).
3. Quick join's link SHALL update as the live room list changes, with no page reload.
4. If the room fills before the player arrives, the room page's existing "room full" handling applies; nothing new is needed.

### B3. Limits

1. Phones and desktop both; tap targets stay at least 44px tall.
2. Light and dark themes both read right.

## Room list cap

RL1. The Ghost Rooms zone on the home page SHALL show at most 8 house cards: the first 8 rooms in today's sortRoomCards order (fullest first).
RL2. WHEN more than 8 rooms are live, a 9th card SHALL show "+N more rooms" (N = live rooms minus 8), in the house-card style, as a link to /rooms, at least 44px tall, in the tab order after the houses.
RL3. WHEN 8 or fewer rooms are live, no "+N more rooms" card shows.
RL4. The full list stays on /rooms. Check /rooms lists every public room today; if it does not, stop and tell me.
RL5. Quick join (quickJoinHref) still looks at ALL live rooms, not only the 3 shown.
