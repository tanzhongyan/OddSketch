# Daily Dig end-screen card layout

## Intent

The drawing cards in the end-screen shaft are too small to read, but simply growing them makes them crash into each other. Cards get bigger, alternate sides, never touch, and never face each other, and a tap opens the drawing full size.

## Goals

- Bigger cards that stay readable and tidy.
- Each card opens the drawing viewer; the depth number anchors the confetti.
## Non-goals

- Changing the shaft art, the count-up, the buttons or the billboard.
## Anti-goals

- Cards that overlap, cover the depth scale tags, hide their true depth, or make the page scroll sideways.

## Requirements

### 1. Size

As a player, I want bigger drawing cards, so I can see what I drew.
1.1 WHEN the viewport is 1180 px wide or more THE SYSTEM SHALL draw each card 96 px wide; below 1180 px, 64 px wide. Cards keep 4:3.

### 2. Sides

2.1 THE SYSTEM SHALL place round 1, 3, 5, 7 cards on the left of the shaft centre and round 2, 4, 6 cards on the right.

### 3. Facing

"Facing" is the side of the card where its depth dot, tier dot, power-up mark and Best find tag sit.
3.1 THE SYSTEM SHALL face rounds 1 and 2 right, rounds 3 and 4 left, round 5 left and round 6 right (away from each other), and round 7 right; past 7 rounds the cycle repeats every 6.
3.2 For any two neighbouring cards THE SYSTEM SHALL never have the left card face right while the right card faces left.

### 4. No touching

4.1 For any rounds THE SYSTEM SHALL keep every card box (card plus its dot and tags) from overlapping any other.
4.2 WHEN a card would overlap a box above it THE SYSTEM SHALL move it down by the least amount that leaves an 8 px gap.

### 5. True depth

5.1 THE SYSTEM SHALL keep each card's depth dot at its round's real depth.
5.2 WHEN a card was moved down THE SYSTEM SHALL join its dot and the card with a thin 2 px line in the theme border colour.

### 6. Tags

6.1 THE SYSTEM SHALL keep the Best find tag, power-up mark and tier dot, placed on the card's facing side.

### 7. Opening a drawing

7.1 THE SYSTEM SHALL make each card a button named "Round N: <guess>, X metres, open drawing", or "Round N: nothing dug up, X metres, open drawing".
7.2 WHILE the end-screen animation is still running THE SYSTEM SHALL let a card tap only skip the animation, as a tap anywhere does today.
7.3 WHEN the animation is done and the player taps a card THE SYSTEM SHALL open the DrawingViewer on that round, and return focus to that card on close.

### 8. Confetti

8.1 THE SYSTEM SHALL pass the depth number element as ConfettiBurst's anchor and pass big = (a round reached moonstone OR beatPercent >= 90).

### 9. Nothing else moves

9.1 THE SYSTEM SHALL leave the depth number, layer name, streak, buttons, billboard, share and countdown unchanged, and the shaft the same size.
9.2 THE SYSTEM SHALL keep cards off the depth scale tags (80 m, 100 m) and inside the shaft box.
9.3 WHEN the viewport is 320 px wide THE SYSTEM SHALL not scroll sideways.
9.4 THE SYSTEM SHALL keep today's reduced-motion behaviour.
