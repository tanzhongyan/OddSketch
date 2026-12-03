# Shop rarity layout: requirements

Owner: WeiShen. Status: draft for approval. Screenshot of today's shop:
/Users/sklo/.kiro/crew/uploads/f45b6327e3204d008f80c44bb3a43677_pasted-image-20261203-165448630.png

## Glossary

- Sponsor item: a cosmetic with `obtain === "sponsor"`.
- Kind group: all shown entries of one kind (Tools, Characters, Pens, Frames, Power-ups).
- Rarity edge: the thick coloured card border that shows an item's rarity.

## R1 Sponsor cards are tall, top left of their group

1. A sponsor item SHALL stay in its own kind group (the Golden Spoon stays in Tools).
2. Inside its group, a sponsor item SHALL come first (top left), before every other entry.
3. A sponsor card SHALL span 1 column and 2 rows of the grid, at every width (phones too).
4. The grid SHALL fill the space beside the tall card with the next cards (dense flow), leaving no hole.
5. Reference picture: /Users/sklo/.kiro/crew/uploads/dd2dc5eeb0e04f22ae2bbb2038f83d89_pasted-image-20261203-170309157.png
## R2 Kind groups with a break line

1. THE shop SHALL list all shown entries in kind groups in this order: Tools, Characters, Pens, Frames, Power-ups.
2. Each group SHALL start with a visible heading (the kind label) and a horizontal rule line above it, except the first group on the page.
3. Inside a group: sponsor items first, then today's order (rarity, price, name).
4. A group with no shown entries SHALL not render.
5. Filters keep working: the grid shows only entries that pass the filter, grouped as above.
6. Headings are real h3 elements under the existing sr-only "Shop items" h2, so screen readers can jump by group.

## R3 Rarity edges

1. Every cosmetic card SHALL have a 4px border in its rarity colour:
   common grey, rare blue, epic purple, limited pink, unobtainable dark red.
2. Sponsor cards SHALL keep the gold border (sponsor-gold), 4px.
3. Starter items and power-up offer cards SHALL keep today's normal border.
4. The tried-on outline, the dashed revoked border and the sponsor sparkle SHALL keep working.
5. Each edge colour SHALL reach WCAG 3:1 against the card colour in light and dark themes (checked by `make contrast`).

## R4 Pills match the edges

1. THE rarity pill SHALL use the same hue as its edge: a pale fill of that hue, the edge colour as the pill border, and rarity-ink text.
2. Pill text SHALL stay at least 4.5:1 against its fill (checked by `make contrast`).
3. The rarity word stays in the pill; colour is never the only signal.

## R5 Phones

1. At 320px wide the shop SHALL have no sideways scroll, and every heading, line and card fits.
2. Tap targets stay at least 44px.

## Out of scope

- No change to prices, filters, the try-on panel, the server or the database.
- No change to the rarity colours used outside the shop.
