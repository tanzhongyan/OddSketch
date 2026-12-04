# Daily Dig drawing viewer

## Intent

On the Daily Dig end screen the drawings are small. A player can open any drawing full size to admire it, and step through all the rounds.

## Goals

- A reusable viewer component with plain props, picture first.
## Non-goals

- Fetching data, sharing, or downloading a drawing.
- Wiring it into the end screen (the card-layout work does that).
## Anti-goals

- A viewer that scrolls sideways on a phone, traps focus after closing, or looks different from the card's frame and pen.

## Requirements

### 1. Open

As a player, I want to open a drawing full size, so I can see what I drew.
1.1 WHEN index is a number THE SYSTEM SHALL show a modal dialog for rounds[index].
1.2 WHEN index is null THE SYSTEM SHALL show nothing.

### 2. Contents

2.1 THE SYSTEM SHALL show, from the top: the title "Round N of T" (N = round number, T = rounds.length) and "Dug to X m" (the depth reached after that round).
2.2 THE SYSTEM SHALL then show the drawing large, at 4:3, inside FramedDrawing with the round's frame, drawn by StaticCanvas with the round's pen.
2.3 THE SYSTEM SHALL then show "The game guessed <guessText(label)>", the TierBadge, and "👑 Best find" when the round is the best find.

### 3. Nothing dug up

3.1 WHEN a round has no tier or no drawing THE SYSTEM SHALL show a ✕ in a 4:3 box styled like the card's empty box, and the text "Nothing dug up", with no guess line or tier badge.

### 4. Moving between rounds

4.1 WHEN the player presses the › button or ArrowRight THE SYSTEM SHALL call onIndexChange with the next index; ‹ or ArrowLeft, the previous.
4.2 WHEN on the first round THE SYSTEM SHALL disable ‹ and ignore ArrowLeft; on the last round, › and ArrowRight.
4.3 THE SYSTEM SHALL show "N / T" between the buttons, and name the buttons "Previous round" and "Next round".

### 5. Closing

5.1 WHEN the player presses Esc, the ✕ close button, or taps outside THE SYSTEM SHALL call onClose.
5.2 WHEN the viewer closes THE SYSTEM SHALL return focus to the finalFocus element when one is given.

### 6. Size

6.1 WHEN the viewport is 700 px wide or more THE SYSTEM SHALL keep the dialog at most 480 px wide.
6.2 WHEN the viewport is 320 px wide THE SYSTEM SHALL fill the width less the dialog's margins, with no sideways scroll, and keep the drawing at 4:3.

### 7. Access and themes

7.1 THE SYSTEM SHALL name the dialog with its title "Round N of T".
7.2 THE SYSTEM SHALL use theme colours only, so it reads in light and dark.
7.3 IF reduced motion is on THEN THE SYSTEM SHALL open and close with no animation.
