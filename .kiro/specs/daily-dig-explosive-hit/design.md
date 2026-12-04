# Daily Dig: explosive hits (design)

- **Red-gap fix.** Move the jolt/shake to a wrapper that holds BOTH the sky and the ground (inside the camera wrapper). While it shakes, scale it up just enough (about 1 + 2*peak/viewWidth) so no edge uncovers. Set ShaftView's background to the sky colour (bg-sky-scene) as a backstop. Prove R9 by sampling the view's edge pixels in frames during hits at the top of the shaft and deep down.
- **Effects.** Extend crumbsFor in dig-fx.ts (count, size, arc via two nested elements: x/rotation on the outer element, y on the inner element with ease-out up then ease-in down, or WAAPI keyframes with offsets) and add pure helpers: powerFor(k, n), rocksFor(seed, crossing), puff layout. DigCrumbs renders the fountain; a small DigPuff and LayerBreak component (in dig-crumbs.tsx or shaft-column.tsx) render the puff and the rocks/cracks.
- **Hit-stop.** DigToolSprite holds the contact frame for 60 ms (keyframe offset), and the burst and shake start 60 ms after the hit (delay), so total timing is unchanged.
- **Sound (dig-sound.ts).** hit(voice, power=1) builds a noise buffer, a biquad filter and a low sine thump; add boom() and sparkle(tierIndex). dig-scene calls boom on a crossing and sparkle on the gem in place of clink and ding. Remove clink and ding only if nothing else uses them (grep first). Keep every call a no-op while sound is off and never throwing.
- **Constants** go in motion.ts.

## Tasks

1. Save the spec files; biome format.
2. Before shots and video: dig-scene stories, a dig with several hits from 0 m (top of shaft) and one crossing a layer, at 390 and 1440 px, light and dark. Capture frames during a hit at the top of the shaft that show the red gap today (sample the top edge pixels).
3. Tests first (red): dig-fx.test.ts (counts, sizes, power scaling, same seed same chunks, rocks 6-10), dig-sound.test.ts (hit with power, boom, sparkle, all no-op when off, no throw without AudioContext), and a pure test for the shake cover scale. Then build; green.
4. R9 fix in shaft-column.tsx.
5. Hit-stop, shake, build-up (dig-scene.tsx, dig-tool.tsx, motion.ts).
6. Fountain and puff (dig-crumbs.tsx, dig-fx.ts).
7. Layer break cracks, rocks, boom (shaft-column.tsx, dig-scene.tsx).
8. Sounds (dig-sound.ts) and wiring in dig-scene.tsx.
9. Reduced motion and skip: check in the browser (emulated reduced motion) that no effect renders and a skip stops them.
10. After shots and short videos (Playwright recordVideo) at 390 and 1440, light and dark (html class "dark"): one normal hit, the last hit, a layer crossing, the gem. View the shots. Measure R9 edge pixels before and after. Check there is no sideways scroll at 390.
11. make test-unit, make lint, make typecheck, make knip, make anti-slop, make policy; biome format your files.
12. Commit with the lock and explicit paths: "feat(daily-dig-explosive-hit): hit-stop, dirt fountain, layer break and crunchy sound".
