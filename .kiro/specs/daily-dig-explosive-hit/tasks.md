# Daily Dig: explosive hits (tasks)

- [ ] 1. Save the spec files (requirements.md, design.md, tasks.md); biome format --write on them.
- [ ] 2. Before shots and video: dig-scene stories for a dig with several hits from 0 m and one crossing a layer, at 390 and 1440 px, light and dark. Capture frames during a hit at the top of the shaft that show the red gap today.
- [ ] 3. Tests first (red): dig-fx.test.ts (counts, sizes, power scaling, same seed same chunks, rocks 6-10), dig-sound.test.ts (hit with power, boom, sparkle, no-op when off, no throw without AudioContext), and a pure test for the shake cover scale. Build; green.
- [ ] 4. R9 fix in shaft-column.tsx.
- [ ] 5. Hit-stop, shake, build-up (dig-scene.tsx, dig-tool.tsx, motion.ts).
- [ ] 6. Fountain and puff (dig-crumbs.tsx, dig-fx.ts).
- [ ] 7. Layer break cracks, rocks, boom (shaft-column.tsx, dig-scene.tsx).
- [ ] 8. Sounds (dig-sound.ts) and wiring in dig-scene.tsx.
- [ ] 9. Reduced motion and skip: in the browser (emulated reduced motion), no effect renders and a skip stops them.
- [ ] 10. Shots and short videos (Playwright recordVideo) at 390 and 1440, light and dark (html class "dark"): one normal hit, the last hit, a layer crossing, the gem. Measure R9 edge pixels before and after. Check no sideways scroll at 390.
- [ ] 11. make test-unit, make lint, make typecheck, make knip, make anti-slop, make policy; biome format own files.
- [ ] 12. Commit with the gate lock and explicit paths: "feat(daily-dig-explosive-hit): hit-stop, dirt fountain, layer break and crunchy sound".
