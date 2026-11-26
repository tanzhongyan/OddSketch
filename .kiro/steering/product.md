---
inclusion: always
---

# Product

OddSketch is a web drawing game for Kiroween 2026 (Resurrection category). Players doodle on a pixel canvas, an in-browser CNN names the doodle, and the rarer the answer, the deeper it is buried in the graveyard. Stage is `poc`: three builders, nine days.

Three pillars, all P0 (S2): Daily Dig (one ranked 20-second round a day), Ghost Rooms (hot-potato multiplayer with lives) and Ad Bounties (players draw ads for brands, others vote, winners go on the billboard).

Rules that shape every change:

- Recognition is the client-side QuickDraw CNN only, never a vision LLM (S7). The server stores the reported label and confidence unchecked, so rarity is best-effort (S8).
- Players draw on the canvas; there is no image upload (game-design shared engine).
- Real prizes come only from sponsor campaigns, never from points (S17, A6). Demo brands are fictional (S18), and product UI avoids Nintendo, Microsoft and Krillion names and look-alikes (A13).
- In the decisions log, S rows are settled, A rows are unconfirmed defaults, and Q rows are open. Do not settle a Q row in code; ask the owner.

Sources:

- Brief: #[[file:docs/product/brief.md]]
- Decisions log: #[[file:docs/product/decisions.md]]
