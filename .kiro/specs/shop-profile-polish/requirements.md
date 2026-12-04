# Shop and profile polish (requirements)

Owner reports 2026-12-03 and repro on 2026-12-04 (local, seeded `player@`):

- Sponsor cards swap the rarity border for gold (`item-card.tsx:171`), show both "Unobtainable" and "Sponsor", and sit in the 3-column grid.
- Prices mix USD with old SGD.
- Sorting by item type with sponsors first exists, but it isn't the default.
- Selection feedback mixes borders and words.
- Players can't change their display name.
- The "shop closed" cold-start bug is fixed in `perf-free-tier` P5.

## Requirements

### SP1 Shop layout

1. THE default view SHALL group by item type, in a fixed order. Each group SHALL open with a heading and a rule line. Within a group, sponsor items come first, then rarity from highest to lowest. No separate "sponsor first" filter.
2. Sponsor items SHALL span 2×2 cells on screens at least 700 px wide (1 column on mobile). They SHALL keep their rarity border and add a "Sponsored" ribbon; the gold border is dropped.
3. Sponsor items SHALL not show "Unobtainable".
4. Every price SHALL show in USD minor units from one formatter. The remaining SGD sponsor prices SHALL move to USD (a data fix in the seeders and migration seed).
5. Rarity border colours SHALL come from tokens and pass `make contrast` against both themes.

### SP2 Selection is not a border colour

1. "Equipped", "Trying on" and "Selected" SHALL show as a corner badge with an icon and a text label. The card border stays the rarity colour. No purple selection outline anywhere.
2. Keyboard focus SHALL keep a visible focus ring, distinct from rarity colours.

### SP3 Display name

1. THE profile card SHALL have "Edit name". Names are 3 to 20 characters, letters, numbers, spaces, `_` and `-`, trimmed, and run through the existing profanity filter if one exists (else a small blocklist).
2. A protected mutation `profile.rename` SHALL check `ctx.ownerId`, rate-limit to 3 changes per day, and return typed errors (`name_invalid`, `rate_limited`). Names need not be unique; the profile shows the player id suffix where two players share a name.
3. Guests SHALL be able to rename too. The name carries over on a merge unless the target already has one.

### SP4 Proof

1. Unit and DB tests for `profile.rename`, including tenant isolation (cannot rename another player).
2. Storybook stories for the shop groups, the 2×2 sponsor card and the badges in light and dark.
3. Before and after shots at 390, 700 and 1440 px.
