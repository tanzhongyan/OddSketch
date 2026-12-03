# Profile cosmetics row and picker: requirements

Owner: WeiShen. Status: draft for approval.
Owner's sketch: /Users/sklo/.kiro/crew/uploads/dcb8c438df5c4e138c544593f63ed484_pasted-image-20261203-170546976.png

## Glossary

- Slot: one card in "Your cosmetics" showing the equipped item of one kind.
- Picker: the one popup used to change the item of any kind.
- Locked item: a catalogue item of that kind the player does not own and can still get.

## R1 One row of slots

1. "Your cosmetics" SHALL show exactly 4 slots in this order: Tools, Characters, Pens, Frames, each with its kind label above it.
2. Each slot SHALL show the equipped item's card as today: art, name, rarity or Starter pill, description.
3. Each slot's button SHALL read "Change tool", "Change character", "Change pen" or "Change frame".
4. At 700px and wider the 4 slots SHALL sit in one row. Below 700px they SHALL sit as 2 x 2.
5. A kind with nothing equipped SHALL show its starter item (as `lookOf` does today).
6. The "Open shop" link stays at the top right. No other header button.
7. The old full list of owned items under each kind SHALL be removed (it moves into the picker).

## R2 Opening and closing the picker

1. Tapping the slot's button or anywhere on the slot card SHALL open the picker for that kind.
2. The picker SHALL reuse the shared dialog in src/shared/components/ui/dialog.tsx, with its built-in close button (top right).
3. The picker SHALL close on the close button, the Escape key, or a tap outside it.
4. Focus SHALL move into the picker on open and return to the slot that opened it on close.

## R3 Picker content

1. Title: "Change tool" (or character, pen, frame). Line under it: "Tap one to equip it".
2. Section "Yours": every owned item of that kind, in the shop's sort order.
3. Section "In the shop": locked items of that kind that are on sale today, greyed (50% opacity) with a lock mark and their price ("1,100 pts") or "Sponsor".
4. Ended, sold-out, retired and request/event-only items SHALL not show in "In the shop".
5. WHEN no locked item exists for that kind, THE "In the shop" section SHALL not render.
6. Each tile: small art, name, a 3px rarity edge in the shop's rarity colours; the equipped tile gets a purple ring and the word "Equipped".

## R4 Picking

1. Tapping an owned tile SHALL equip it (same `equip` mutation as today) and keep the picker open; the ring moves to it.
2. While the equip is in flight, that tile SHALL show "Equipping..." and other tiles stay tappable only after it settles.
3. Tapping the already equipped tile SHALL do nothing.
4. Tapping a locked tile SHALL go to /shop?kind=<kind>.
5. Equip errors use today's status region announce.

## R5 Phones and access

1. At 320px: no sideways scroll; the picker is the full width minus 16px each side, 3 tiles per row, scrolls inside if tall.
2. At 700px and wider: picker max width 560px, 4 tiles per row.
3. Tiles are buttons (owned) or links (locked), each at least 44px tall, with an accessible name like "Equip Pointy Pete" or "Get Twirly Drill in the shop".

## Out of scope

- No server, database or shop-page change. No change to the shop's own cards.
