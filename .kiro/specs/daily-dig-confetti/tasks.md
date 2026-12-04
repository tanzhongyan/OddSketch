# Tasks: Daily Dig confetti

- [ ] 1. Save the spec files and biome format them.
- [ ] 2. Write tests first and run them red: confetti.test.ts (full circle, waves, cannons only on big days, sizes and strips), confetti.property.test.ts (P1-P4 with fast-check), summary-motion.test.ts (new confettiCount ranges). Put the red output in the done note.
- [ ] 3. Rewrite confettiFor in confetti.ts and confettiCount in summary-motion.ts. Tests green.
- [ ] 4. Rewrite ConfettiBurst: optional anchor and big, fixed portal layer, ring, two waves, cannons, in-column fallback with no anchor.
- [ ] 5. confetti-burst.stories.tsx: a story with an anchor number that replays (key change), normal and big day. Static Storybook on port 6110, Playwright frames at about 0, 150, 400 and 900 ms at 390 and 1440 px, light and dark. View them.
- [ ] 6. make test-unit, make lint, make typecheck, knip (as make check runs it), make anti-slop, make policy. Biome format your files.
- [ ] 7. Commit with the lock and explicit paths, message "feat(daily-dig-confetti): burst from the number, ring, two waves, big-day cannons". Check git show --stat HEAD has only your files.
- [ ] 8. Done note and work_report done.
