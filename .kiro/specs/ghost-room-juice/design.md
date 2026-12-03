# Ghost room juice: design

## Files

| File                                                                                                    | Change                                                                                     |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| packages/shared/contract/room-settings.ts                                                               | fuseSeconds limits 8 / 60 / 30                                                             |
| packages/shared/contract/room-settings.test.ts, match/fuse.test.ts, match/room-machine.property.test.ts | update for new limits                                                                      |
| workers/src/*.test.ts that hard-code 15 or 30                                                           | update only where the old default or max is asserted                                       |
| src/features/daily-dig/hints.ts                                                                         | `thingsThatCount(classes, guess, used?)` adds `used: boolean` per row                      |
| src/features/daily-dig/components/things-that-count.tsx                                                 | optional `used` prop; used rows `line-through opacity-50`                                  |
| src/features/daily-dig/components/sound-toggle.tsx                                                      | optional `label` prop (default stays "Dig sound")                                          |
| src/features/daily-dig/index.ts                                                                         | export `SoundToggle`, `useSoundSetting` (export lines only)                                |
| src/features/ghost-rooms/lib/pumpkin-motion.ts                                                          | NEW: all timings, sizes, counts, crack paths, tick gaps                                    |
| src/features/ghost-rooms/lib/room-sound.ts                                                              | NEW: `createRoomSound()` -> `{ setEnabled, unlock, tick, crack, fizz, boom, pop, patter }` |
| src/features/ghost-rooms/lib/room-sound.test.ts                                                         | NEW                                                                                        |
| src/features/ghost-rooms/components/fuse-balloon.tsx                                                    | new pumpkin art, faces, cracks, sweat                                                      |
| src/features/ghost-rooms/components/pumpkin-burst.tsx                                                   | NEW: the explosion layer (WAAPI, runs once)                                                |
| src/features/ghost-rooms/components/fuse-balloon.test.tsx / .stories.tsx                                | per stage, popped, reduced motion                                                          |
| src/features/ghost-rooms/components/match-screen.tsx                                                    | hint box, sound toggle, tick loop, burst wiring                                            |
| src/features/ghost-rooms/components/match-screen.stories.tsx                                            | updated                                                                                    |

The daily-dig files above are created by the dig-juice task; this task edits them only after dig-juice commits.

## Sound

- Same shape as `dig-sound.ts`: oscillators plus a short noise buffer, gain envelopes, lazy AudioContext on unlock.
- tick: square 1500 to 1400Hz, 30ms, gain 0.08. crack: highpass noise 2500Hz 70ms + triangle 220 to 90Hz. fizz: bandpass noise 2500 to 7000Hz, 600ms, 500ms attack. boom: lowpass noise 1200 to 80Hz 600ms + sine 140 to 38Hz 450ms. pop: sine 500 to 1600Hz 90ms. patter: triangle 900-1400 to 600Hz 30ms.
- `room-sound.ts` keeps its own enabled flag; match-screen calls `setEnabled` from `useSoundSetting()`.
- Tick loop: a `useEffect` in match-screen while a turn runs, gap from stage via `pumpkin-motion.ts`; cleared on turn change, popped, passed, unmount and `visibilitychange` hidden.

## Burst

- `PumpkinBurst` mounts on outcome "popped" for one `seq`, plays via `element.animate` on SVG nodes in a 100x100 viewBox (rind path: curved wedge with a pale flesh line; seeds: ellipses), then calls `onDone`.
- Random spread from a seeded RNG (seed = turn seq) so stories and tests are stable.
- Calls `roomSound.fizz()` at wind-up and `boom()`, `pop()` at burst, `patter()` on every third landing.

## Hint box

- match-screen passes `classes={turn.classes}`, `guessLabel={state.guess?.label ?? null}`, `used={state.tombstones}`.
- Wide: in the left column under `TombstoneList`. Narrow: collapsible under the pumpkin.

## Tests

- room-settings: default 30, max 60, 61 refused.
- hints: used flag set for tombstones; order unchanged.
- room-sound: disabled does nothing; no AudioContext does nothing; each call makes nodes when enabled (fake context).
- fuse-balloon: face and crack count per stage; reduced motion has no animate classes.
- pumpkin-burst: calls onDone once; reduced motion renders static POP and no animations.
- match-screen: hint box shows classes, ticks the guess, crosses tombstones; toggle present.
