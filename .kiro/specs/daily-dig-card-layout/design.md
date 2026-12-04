# Design: Daily Dig end-screen card layout

## Approaches

- A. Keep cards inside the shaft and only grow them: they collide. Rejected.
- B. Bigger cards, strict alternating sides, a fixed facing cycle, and a push-down layout so nothing touches (picked by the owner).
- C. Much bigger cards, about 140 px: cover each other and the scale. Rejected.

## Decided

- New pure module card-layout.ts:
  - facingFor(i): "left" | "right" from the cycle in 3.1 (i is 0-based).
  - sideFor(i): i even = "left", odd = "right".
  - layoutCards({ depthPx: number[], cardW, cardH, tagW: number[], gap: 8, centreX, offsetX }) returns per card { side, facing, x, top, dotTop } where dotTop is the true depth and top >= dotTop - cardH / 2 is pushed down until the box clears every earlier box with an 8 px gap.
- daily-summary.tsx uses layoutCards for each marker: card width 96 / 64 by a 1180 px media check, the row's flex direction follows facing, and the node is shifted down by (top - (dotTop - cardH / 2)); a 2 px line joins the dot and the card when shifted.
- Horizontal offset grows from today's 48 px so the bigger cards clear the centre; the left card's outer edge stays at least 56 px from the box's left edge so the scale tags stay clear.
- Each card becomes a Button (ghost style, no extra padding) with the name in 7.1. Its onClick: if not done, let the click bubble so the skip still runs; if done, stopPropagation and open the viewer at that round.
- Viewer state: openIndex: number | null; rounds mapped to ViewerRound with depthMetres = cumulative depth and best = (round === best). finalFocus = the tapped card's ref.
- Confetti: a ref on the depth number <p>; pass anchor and big to ConfettiBurst.
- Wiring of the viewer and confetti happens only after both other chats have committed.

## Left to the builder

- Exact offsets and tag widths, within 9.2.

## Correctness properties

- P1. For any 1-12 rounds with any depths (including repeats and 0 m rounds) and either card size, no two card boxes overlap and each gap is at least 8 px. Validates: 4.1, 4.2
- P2. For any rounds, for every neighbouring pair, not (left faces right and right faces left). Validates: 3.2
- P3. For any rounds, dotTop equals the true depth px and top is never above dotTop - cardH / 2. Validates: 5.1, 4.2
- P4. For any i, sideFor alternates and facingFor follows the 6-step cycle. Validates: 2.1, 3.1
