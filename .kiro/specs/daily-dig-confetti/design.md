# Design: Daily Dig confetti

## Approaches

- A. Keep the in-column burst and only widen it: still clipped and still off the number on wide screens. Rejected.
- B. Fixed full-viewport layer placed at the number's on-screen centre (picked by the owner): no clipping, right origin at every width.
- C. Canvas-based particle engine: more work and a new dependency. Rejected.

## Decided

- ConfettiBurst props: { seed, count, play, big?: boolean, anchor?: RefObject<HTMLElement | null> }. big and anchor are optional so daily-summary.tsx (owned by the card-layout work) compiles unchanged; the card-layout work passes them.
- With an anchor: when play turns on, read anchor.getBoundingClientRect() once; render through createPortal into document.body a layer "pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden; origin = rect centre.
- Without an anchor: today's in-column absolute layer and origin (top-14 left-1/2).
- Spread: 300 px when window.innerWidth >= 700, else 150 px, read when play turns on.
- confettiFor(seed, count, { spreadPx, big }) returns Bit[] with: dx, dy (peak offset), rotateDeg, colourIndex, delayMs, sizePx, strip (boolean), wave ("main" | "second" | "cannon-left" | "cannon-right"). Main: angles over 360, delays 0-120 ms. Second: 25-35 bits, delays 150-270 ms, distance 40-70% of spread. Cannons only when big: 30-40 each, start at the bottom corners, shoot up and inward.
- confettiCount: normal 70 + floor(rand * 31) (70-100); big = min(200, 2 * normal). Zero depth = 0.
- One <style> with keyframes for bits (fast ease-out burst to peak at about 8% of 1600 ms, then fall about 190 px and fade) and the ring (scale 0.1 to 1.6, fade within 400 ms).
- Reduced motion: the caller already sets play false; the component also renders nothing under prefers-reduced-motion.

## Left to the builder

- Exact easing curves, ring colour from the tier colours, z-index if 50 clashes.

## Correctness properties

- P1. For any seed and count 0-200 and either spread, the bit total = count + second-wave size (25-35) + cannon bits (60-80 when big, else 0). Validates: 4.1, 4.2, 6.2, 6.3
- P2. For any seed and count, every main and second bit has sqrt(dx^2+dy^2) <= spreadPx, main delays in [0,120], second delays in [150,270]. Validates: 2.2, 4.2
- P3. For any seed and count, confettiFor gives equal results on two calls. Validates: 8.1
- P4. For any summary, confettiCount is 0 at zero depth, in [70,100] on a normal day, in [140,200] on a big day. Validates: 4.1, 6.1, 7.5
