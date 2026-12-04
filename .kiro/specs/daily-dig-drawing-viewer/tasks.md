# Tasks: Daily Dig drawing viewer

- [ ] 1. Save the spec files and biome format them.
- [ ] 2. Tests first, run red: drawing-viewer.test.tsx (opens on the given round; contents order; nothing-dug-up round; ‹ › and arrow keys with limits; Esc and close call onClose; focus returns to finalFocus; dialog name), drawing-viewer.property.test.ts (P1, P2 with fast-check). Put the red output in the done note.
- [ ] 3. Build drawing-viewer.tsx. Tests green.
- [ ] 4. drawing-viewer.stories.tsx: open on a drawing, nothing dug up, best find, first and last round. Static Storybook on port 6111, Playwright shots with the dialog open at 320 and 1440 px, light and dark. View them; check no sideways scroll at 320.
- [ ] 5. make test-unit, make lint, make typecheck, knip (as make check runs it), make anti-slop, make policy. Biome format your files.
- [ ] 6. Commit with the lock and explicit paths, message "feat(daily-dig-drawing-viewer): full-size drawing viewer". Check git show --stat HEAD has only your files.
- [ ] 7. Done note and work_report done.
