# Shop rarity layout: tasks

One worker (claude-haiku-5.5). Test first for every code step. Commit on local main with explicit paths.

- [x] 1. Save these spec files into `.kiro/specs/shop-rarity/` (requirements.md, design.md, tasks.md).
- [x] 2. Colours: add the edge colours, retint 2 fills, add contrast pairs in packages/shared/tokens.ts; run `make tokens` then `make contrast` until both themes pass.
- [x] 3. Write failing tests for `groupEntries()`, then build it in view-model.ts.
- [x] 4. Write failing edge tests in item-card.test.tsx, then add the `rarity` prop to `ShopCardShell` and the pill border change.
- [x] 5. Split the grid in shop-client.tsx into kind groups with break lines; sponsor cards 1x2 tall, top left of their group; add the story.
- [x] 6. Check at 320px, 700px and 1180px in Storybook: no sideways scroll, sponsor card 1 wide and 2 tall at every width, no holes.
- [x] 7. Run `make test-unit`, `make lint`, `make typecheck`, `make contrast`; commit once with explicit paths.
