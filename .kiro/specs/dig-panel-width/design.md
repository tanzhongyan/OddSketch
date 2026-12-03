# Design: dig-panel-width

- `src/features/daily-dig/components/daily-round.tsx`: export `ROUND_GRID_COLUMNS = "min-[700px]:grid-cols-[300px_minmax(0,1fr)] min-[1180px]:grid-cols-[340px_minmax(0,1fr)_300px]"` and use it in `grid()` for every phase. The `digging` branch with 420px and 520px goes away.
- Test in `daily-round.test.ts`: `ROUND_GRID_COLUMNS` holds `340px` and `300px` and holds neither `420px` nor `520px`.
- Proof: Storybook screenshots of the dig phase at 1180, 1440 and 1920px, before and after, in `/Users/sklo/.kiro/crew/workspace/scratch/dig-panel/`.
