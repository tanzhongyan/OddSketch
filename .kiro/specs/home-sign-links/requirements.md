# Home sign links: requirements

## Introduction

The three signs on the home hill (Daily Dig, Ghost Rooms, Doodle Requests) look clickable but are plain headings. Each sign becomes one link to its page. The look does not change.

## Requirements

1. WHEN a user clicks or taps anywhere on a sign THEN the app SHALL open its page: Daily Dig -> /daily, Ghost Rooms -> /rooms, Doodle Requests -> /board.
2. Each link's accessible name SHALL be the sign's title only.
3. The sign SHALL look the same as before: text, colours, tape, tilt and hover tilt. The text SHALL NOT turn blue or be underlined.
4. The pointer SHALL be a hand (cursor: pointer) over the sign.
5. WHEN a keyboard user tabs to a sign THEN it SHALL show the same focus ring (focusOutline) as the buttons.
6. Nothing else on the page SHALL change or move: buttons, village, notice board, dig tag, legal links.
7. Each sign SHALL be a tap target of at least 44 px at 320 px wide.
8. The sign SHALL keep data-no-scribble, so drawing never starts on it.
