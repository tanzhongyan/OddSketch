# Design: Dig Juice

All files are under `src/features/daily-dig/components/` unless a path says otherwise.

## Tool (R1)

- `dig-tools.ts` (new): `BREAK_QUIRKS: Record<string, string>` and `digToolFor(id: string | null | undefined): DigTool`. Name comes from `CATALOGUE_SEED` in `src/features/cosmetics/catalogue.ts` (client-safe, kind "tool"). An unknown or missing id gives the Wobble Spade. `DigTool` stays `{ id, name, breakQuirk }`; the picture is always `/cosmetics/${id}.svg`.
- `use-equipped-tool.ts` (new): `useEquippedTool(): DigTool`. A react-query read of `client.profile.me.query()` (key `["profile","me"]`, `retry: 1`, `staleTime: 60_000`) through `useTRPCClient()`. Under `FIXTURE_PORTS` it makes no request. Loading, error or no tool gives the Wobble Spade.
- `daily-page.tsx`: `STARTER_TOOL` is removed; `tool={useEquippedTool()}`.

## Effects (R2 to R5, R7)

- `dig-fx.ts` (new, pure, unit-tested):
  - `type MoveStyle = "scoop" | "pick" | "drill" | "hammer" | "truck"`; `moveStyleOf(toolId: string): MoveStyle` (table in R5).
  - `hitAt(plan: DigPlan, k: number): number`: the progress (0 to 1) at which hit k (1-based) lands, `k / plan.blocks`, matching `digAt`'s `blocksBroken`.
  - `metresPerHit(plan: DigPlan): number[]`: `plan.blocks` whole numbers that add up to `toMetres - fromMetres`; the first hits take the remainder. Empty for a fail.
  - `crumbsFor(seed: string, hit: number): Crumb[]` with `Crumb = { dx: number; dy: number; rotateDeg: number; sizePx: number }`: 10 to 16 crumbs from `seededRandom`, `dx` within -90..90, `dy` within -80..-16, `sizePx` 5..10. Same input, same output.
- `motion.ts`: add `SWING_MS = 180`, `HIT_BUMP_PX = 6`, `HIT_FLASH_MS = 80`, `GEM_SPARKS = 20`, `CRUMB_MS = 500`, `METRE_POP_MS = 500`, `LAYER_POP_MS = 300`, `TOOL_PX = 56`.
- `dig-tool.tsx` (new): `DigToolSprite({ tool, style, hit, reduced })`. Draws `<img src="/cosmetics/<id>.svg" alt="" height={TOOL_PX}>` and replays its move each time `hit` changes (CSS keyframes keyed on `hit`). `reduced` draws it still.
- `dig-crumbs.tsx` (new): `DigCrumbs({ seed, hit, colour, reduced })` renders `crumbsFor` as spans that fly and fade over `CRUMB_MS`; renders nothing when reduced or `hit === 0`.
- `tier-gem.tsx` (new): `TierGem({ tier, reduced })`, an inline SVG gem in the tier colour (`tierDot` classes from `tier-badge.tsx`) whose glow lasts `REVEAL_MS[tier]`, with `GEM_SPARKS` sparks flying out in a ring; fades in when reduced.
- `shaft-column.tsx`: `ShaftView` gets `hit?: number` (drives the 6px jolt and the white flash), `popLayer?: boolean` (label scale-up for `LAYER_POP_MS` plus the crack line at the border), and `overlay?: ReactNode` (the "+N m", crumbs and gem, placed at the dig face). The lucide `Shovel` import goes. `ShaftColumn` gets `headerSlot?: ReactNode`, placed between the title and the depth.
- `dig-scene.tsx`: works out the current hit from `digAt`, the move style from `tool.id`, the "+N m" for that hit, whether a layer was just crossed (`plan.crossings`), and passes them down. The broken-tool picture stays. Skip jumps to the end state with no further hits.

## Sound (R6)

- `dig-sound.ts` (new): `type HitVoice = "scoop" | "pick" | "drill" | "hammer" | "truck" | "duck"`. `createDigSound(makeContext?: () => AudioContext | null): DigSound` with `DigSound = { setEnabled(on: boolean): void; unlock(): void; hit(voice: HitVoice): void; clink(): void; ding(tierIndex: number): void; bonk(): void }`. Oscillators plus a short noise buffer and gain envelopes, each sound under 400ms. `ding` frequency rises with `tierIndex` (0 to 5). Disabled, or no AudioContext: every call does nothing. The context is created lazily on `unlock()` or the first call after a user gesture. Exports a shared `digSound = createDigSound()`.
- `use-sound-setting.ts` (new): `useSoundSetting(): [boolean, (on: boolean) => void]` over `localStorage` key `oddsketch.dig-sound` (`"on"` or `"off"`, default off) with `useSyncExternalStore`; server snapshot is `false`. It keeps `digSound.setEnabled` in step.
- `sound-toggle.tsx` (new): `SoundToggle({ className })`, a 44x44px button with `aria-pressed` and `aria-label="Dig sound"`, lucide `Volume2` when on and `VolumeX` when off. Turning it on calls `digSound.unlock()`.
- Wiring (in the effects task, after the sound task lands): `daily-round.tsx` passes `<SoundToggle />` as `ShaftColumn`'s `headerSlot`; `dig-scene.tsx` calls `digSound.hit(voice)` per hit (voice is `"duck"` for duck-scoop, else the move style), `clink()` on a layer crossing, `ding(TIERS.indexOf(tier))` at the end, and `bonk()` on a fail.

## Stories

- `dig-scene.stories.tsx`: one story per move style (wobble-spade, pointy-pete, twirly-drill, brrrt-hammer, chonk-digger), a reduced-motion story and a 320px phone story.
- `sound-toggle.stories.tsx`: off and on.

## From dig-summary-juice

Files under `src/features/daily-dig/components/`.

- `summary-motion.ts` (new; `motion.ts` belongs to dig-juice, so these numbers live beside it): `SUMMARY_SLAM_MS = 250`, `SUMMARY_SLAM_SCALE = 1.6`, `SUMMARY_SHAKE_PX = 8`, `SUMMARY_SHAKE_MS = 300`, `CONFETTI_MS = 1200`, `CONFETTI_COUNT = [40, 60]`, `CARD_POP_MS = 300`, `SUMMARY_CARD_PX_WIDE = 72`, `SUMMARY_VIEW_MAX_PX = 720`.
- `confetti.ts` (new, pure, unit-tested): `confettiFor(seed: string, count: number): Bit[]`, `Bit = { dx: number; dy: number; rotateDeg: number; colourIndex: number; delayMs: number }`, deterministic from `seededRandom`.
- `confetti-burst.tsx` (new): `ConfettiBurst({ seed, count, play })`, absolutely placed, `pointer-events: none`, CSS keyframes, renders nothing when `play` is false.
- `daily-summary.tsx`: the outer wrapper gets `mx-auto max-w-[1180px]`; the shaft box becomes `w-full min-[700px]:w-[320px] min-[1180px]:w-[420px]` with height `clamp(…, 60svh, 720px)`; `VIEWPORT_PX` becomes the measured box height. The shaft's px-per-metre follows the box width (`3.2 * width / 320`), so `cameraPct` stays right at 420px. When the shaft is shorter than the box, `floorMetres` (already a `Shaft` prop) grows so the ground fills it. The slam, shake, card pop, crown drop and confetti hang off the existing `ms` timeline. `skip()` sets a flag that turns the confetti off.
- Stories: `daily-summary.stories.tsx` adds 1180px, 1600px and 320px views, a moonstone day and a reduced-motion view.
