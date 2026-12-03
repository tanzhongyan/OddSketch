# Design: Bigger, louder Daily Dig completion page

Files under `src/features/daily-dig/components/`.

- `summary-motion.ts` (new; `motion.ts` belongs to dig-juice, so these numbers live beside it): `SUMMARY_SLAM_MS = 250`, `SUMMARY_SLAM_SCALE = 1.6`, `SUMMARY_SHAKE_PX = 8`, `SUMMARY_SHAKE_MS = 300`, `CONFETTI_MS = 1200`, `CONFETTI_COUNT = [40, 60]`, `CARD_POP_MS = 300`, `SUMMARY_CARD_PX_WIDE = 72`, `SUMMARY_VIEW_MAX_PX = 720`.
- `confetti.ts` (new, pure, unit-tested): `confettiFor(seed: string, count: number): Bit[]`, `Bit = { dx: number; dy: number; rotateDeg: number; colourIndex: number; delayMs: number }`, deterministic from `seededRandom`.
- `confetti-burst.tsx` (new): `ConfettiBurst({ seed, count, play })`, absolutely placed, `pointer-events: none`, CSS keyframes, renders nothing when `play` is false.
- `daily-summary.tsx`: the outer wrapper gets `mx-auto max-w-[1180px]`; the shaft box becomes `w-full min-[700px]:w-[320px] min-[1180px]:w-[420px]` with height `clamp(…, 60svh, 720px)`; `VIEWPORT_PX` becomes the measured box height. The shaft's px-per-metre follows the box width (`3.2 * width / 320`), so `cameraPct` stays right at 420px. When the shaft is shorter than the box, `floorMetres` (already a `Shaft` prop) grows so the ground fills it. The slam, shake, card pop, crown drop and confetti hang off the existing `ms` timeline. `skip()` sets a flag that turns the confetti off.
- Stories: `daily-summary.stories.tsx` adds 1180px, 1600px and 320px views, a moonstone day and a reduced-motion view.
