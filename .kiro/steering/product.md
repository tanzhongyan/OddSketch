---
inclusion: always
---

# Product

OddSketch is a web drawing game for Kiroween 2026 (Resurrection category). Players doodle on a pixel canvas, an in-browser CNN names the doodle, and the rarer the answer, the deeper it is buried in the graveyard. Stage is `poc`: three builders, nine days.

Three pillars, all P0 (S2): Daily Dig (a daily run of seven 30-second rounds, one ranked run a day), Ghost Rooms (hot-potato multiplayer with lives) and Doodle Requests (a Request gives a short description and an optional reference picture, players draw it, others vote, winners go on the billboard; S58).

Rules that shape every change:

- Recognition is the client-side QuickDraw CNN only, never a vision LLM (S7). The server stores the reported label and confidence unchecked (S8). Rarity is a fixed tier per class and theme, never computed from live play (S50).
- Players draw on the canvas; there is no image upload (game-design shared engine).
- Points buy power-ups and cosmetics, are never sold on their own and never turn into money; there are no real prizes (S17, S27, S63). Demo requester names are fictional (S18), and product UI avoids Nintendo, Microsoft and Krillion names and look-alikes (A13).
- In the decisions log, S rows are settled, A rows are unconfirmed defaults, and Q rows are open. Do not settle a Q row in code; ask the owner.

Sources:

- Brief: #[[file:docs/product/brief.md]]
- Decisions log: #[[file:docs/product/decisions.md]]
