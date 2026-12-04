# Tasks: Daily Dig end-screen card layout

- [ ] 1. Save the spec files and biome format them.
- [ ] 2. Before shots of the end screen (daily-summary stories, done state) at 320, 390, 700, 1180 and 1440 px, light and dark, on static Storybook port 6112. Add a story with 7 rounds where several rounds dig only 0-5 m, so bunching is shown.
- [ ] 3. Tests first, run red: card-layout.test.ts (sides, facing cycle, push-down), card-layout.property.test.ts (P1-P4 with fast-check). Put the red output in the done note.
- [ ] 4. Build card-layout.ts. Tests green.
- [ ] 5. Use it in daily-summary.tsx: 96 / 64 px cards, sides, facing, push-down, connector line, cards as buttons (viewer opening comes in step 8). daily-summary.test.tsx: card names, tap while running only skips.
- [ ] 6. make test-unit, make lint, make typecheck, knip (as make check runs it), make anti-slop, make policy. Biome format your files.
- [ ] 7. Commit with the lock, message "feat(daily-dig-card-layout): bigger alternating cards that never touch".
- [ ] 8. Wait until git log shows commits "feat(daily-dig-confetti)" and "feat(daily-dig-drawing-viewer)" (check every 2 minutes with sleep 120, up to 60 minutes; report progress once while waiting; if still missing after 60 minutes report question). Read /Users/sklo/.kiro/crew/workspace/scratch/batch4/viewer-done.md for the viewer props. Then wire: tap opens DrawingViewer once done, focus returns; anchor and big to ConfettiBurst. Tests first for both (red, then green).
- [ ] 9. After shots at the same widths, plus the viewer open at 320 and 1440 px, plus a confetti mid-burst frame at 1440. View every shot; check no overlap, scale tags clear, no sideways scroll at 320. Re-run the checks in step 6.
- [ ] 10. Commit with the lock, message "feat(daily-dig-card-layout): open the drawing viewer and anchor the confetti". Check git show --stat HEAD has only your files.
- [ ] 11. Done note and work_report done.
