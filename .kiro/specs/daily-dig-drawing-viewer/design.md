# Design: Daily Dig drawing viewer

## Approaches

- A. A new DrawingViewer on the existing Dialog, FramedDrawing and StaticCanvas (picked by the owner): same look as the card, little new code.
- B. A custom full-screen overlay: re-does focus, Esc and backdrop by hand. Rejected.
- C. A separate /daily/round/N page: loses the end screen and needs routing. Rejected.

## Decided

- File src/features/daily-dig/components/drawing-viewer.tsx, exports DrawingViewer, the ViewerRound type and stepIndex.
- ViewerRound = { round: number; depthMetres: number; drawing: <the same stroke type daily-summary passes to StaticCanvas> | null; frame: <same as FramedDrawing frame> | null; pen: <same pen type> | null; label: <same label type guessText takes> | null; tier: <same Tier type> | null; best: boolean }.
- Props: { rounds: ViewerRound[]; index: number | null; onIndexChange: (index: number) => void; onClose: () => void; finalFocus?: RefObject<HTMLElement | null> }.
- stepIndex(index, delta, length) clamps to [0, length - 1]; the buttons and keys use it.
- Dialog with showCloseButton; DialogTitle is visible and carries "Round N of T". Arrow keys handled on the dialog content.
- Pen fallback "plain-crayon", as daily-summary does.

## Left to the builder

- Exact spacing and type sizes, within the theme.

## Correctness properties

- P1. For any length 1-20, any start index in range and any list of -1/+1 steps, stepIndex keeps the index in [0, length - 1]. Validates: 4.1, 4.2
- P2. For any rounds list and index, the title reads "Round {rounds[index].round} of {rounds.length}". Validates: 2.1, 7.1
