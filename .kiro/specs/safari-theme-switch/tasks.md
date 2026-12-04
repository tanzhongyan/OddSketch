# Safari theme switch: tasks

Two chats run in parallel with no shared files.

## Chat A: bake the wobble (R1-R5, R7, R8)

- [ ] 1. Before shots: home at 390 and 1440 px, light and dark, plus the sun and moon.
- [ ] 2. `wobble.test.ts` red, then `wobble.ts` green.
- [ ] 3. Bake the sun and moon only; after shots to WeiShen; wait for his yes.
- [ ] 4. Bake the rest; update the filter tests in `landmarks.test.ts` and `land.test.tsx` red, then green.
- [ ] 5. Final shots; report gzipped HTML growth.
- [ ] 6. make test-unit, lint, typecheck, knip, anti-slop, policy.
- [ ] 7. Commit on local main with explicit paths.

## Chat B: theme fade (R6) and these spec files

- [ ] 1. Save the spec files.
- [ ] 2. `theme-choice.test.ts` red, then the fade in `theme-choice.ts` and `globals.css` green.
- [ ] 3. Same checks; commit on local main with explicit paths.

## After

- [ ] Conductor review against every requirement.
- [ ] Gate chat: the complete check (CI checks plus `lefthook run pre-push` twice, no e2e).
- [ ] WeiShen tries the switch in Safari, then pushes.
