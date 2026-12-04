# Tasks: cosmetic portrait sharp

1. Save the spec (requirements.md) and this plan (tasks.md) in this folder. Run biome format on them.
2. BEFORE: measure the chip rect, character image and frame image boxes at 390 and 1440 px, deviceScaleFactor 2, light and dark, in Chromium. Save shots to scratch/batch5/portrait-sharp/before/.
3. Test first: add cosmetic-scene.test.tsx next to the component. Render ProfilePortrait and TryOnScene. Assert no element has a transform containing "scale(", and that the frame image has the scaled x, y, width and height. Run it and see it fail (red).
4. Change only `Portrait` in cosmetic-scene.tsx. Keep the translate(170 6) group in TryOnScene.
5. Run the test green. AFTER: same shots and measurements as step 2, saved to scratch/batch5/portrait-sharp/after/. Every box must match BEFORE within 0.5 px.
6. Run make test-unit, lint (biome format own files), typecheck, knip, anti-slop, policy. No e2e, no DB tests.
7. Commit on local main with explicit paths only.
8. Write the done note with the commit sha, red and green runs, measurements, shot paths and checks run. Safari itself was not tested.
