# home-one-hill

1. Below 1180 px, no paper shows between the three places (Daily Dig, Ghost Rooms, Doodle Requests). Grass fills it all, from the Daily Dig hill line to the bottom of the page.
2. The title, the Daily Dig sign and everything above the Daily Dig hill line stay exactly as now.
3. The Ghost Rooms and Doodle Requests signs sit on the grass.
4. A full-width river runs between Daily Dig and Ghost Rooms, and another between Ghost Rooms and Doodle Requests, in today's river style.
5. Buttons, room cards, the notice board and the billboard keep their size and order.
6. Scribbling still works on the grass.
7. At 1180 px and wider nothing changes.
8. It looks right at 320, 390, 700, 1024 and 1179 px, light and dark.

## From home-hill-billboards

### Introduction

On laptops and monitors, the bottom of the home page gets a row of 3 billboards standing on grass. Everything above that row stays exactly where it is today. Phones and tablets keep today's layout. All cork boards get longer legs.

### Requirements

1. AT 1180 px and wider, the home page SHALL show a row of 3 billboards at the bottom of the hill section, below the buttons row, standing on the front grass.
2. Board 1 (left) SHALL be today's home billboard (slot home-billboard), exactly as it looks now, with no cork frame and no legs.
3. Boards 2 and 3 SHALL be CorkBoard copies of the Doodle Requests notice board frame (wood frame, dark outline, two posts), with slots home-hill-2 and home-hill-3 inside.
4. The slots SHALL fill in order from billboard.pinned items 1, 2 and 3. An empty slot SHALL fall back as today: the house card at most once per page, otherwise the Requests card.
5. BELOW 1180 px, the row SHALL NOT show, and its slots SHALL NOT mount or count views. The bottom billboard SHALL stay exactly as now.
6. AT 1180 px and wider, the old single bottom billboard SHALL NOT show or mount, because it is board 1 of the row. While the width is still unknown during hydration, no slot SHALL mount.
7. The posts of the notice board and of boards 2 and 3 SHALL show about 70 px below the frame, 2.5x today's 28 px. Nothing else on the notice board changes.
8. Everything above the row SHALL stay pixel-identical to today at every width: title, subtitle, kite, sun, clouds, the far and back hills, the hill line, the river, the 3 signs, the village, the dig site, the notice board frame and the buttons row. The only exception is the notice board's longer legs and whatever they move.
9. The front grass SHALL grow downward by the row's height, so the boards stand on green, not paper. The hill line and all other land bands keep their exact shape and position.
10. The row SHALL work at 1180, 1280, 1440, 1536, 1700, 1920 and 2560 px. Each board SHALL be 300 to 480 px wide, the row SHALL stay centred and not stretch, and nothing SHALL overlap the buttons or the legal links.
11. No existing UI element SHALL be removed or hidden, apart from the single bottom billboard at 1180 px and wider.
12. Each slot SHALL count its own views, as today's billboard does.
13. The page SHALL NOT jump on load: the row's space SHALL be reserved on the server render at 1180 px and wider.

## From home-billboards

Agreed with WeiShen on 2026-12-03, from his sketch `/Users/sklo/.kiro/crew/uploads/2320ced892984ea2a4e38e0770bc9ad1_pasted-image-20261203-162316756.png` (pink and orange crayon boxes in the sky).

### Introduction

The home hill has one billboard, under Doodle Requests. WeiShen wants two more, standing in the sky on posts, as in his sketch. They must not be big enough to cover the page.

### Requirements

#### H1. Two sky billboards (wide screens only)

1. From 1180px wide, the home page SHALL show two billboards in the sky, each a wooden board on two crayon posts, in the house style of the Doodle Requests notice board.
2. Sky board A (the bigger one) SHALL sit in the middle of the sky above Ghost Rooms, between the title and the kite, 320 x 160px, with its posts going down behind the Ghost Rooms sign.
3. Sky board B (the smaller one) SHALL sit above the gap between the Ghost Rooms and Doodle Requests signs, 180 x 140px, with its posts going down into that gap.
4. The boards SHALL never cover a mode sign, a button, the title or the sun. The kite SHALL move left or right so it does not overlap board A.
5. Scribbling on the sky SHALL keep working around the boards; a scribble SHALL not start on a board.

#### H2. Count by screen

1. From 1180px wide: three billboards (board A 320 x 160px, board B 180 x 140px, and today's one under Doodle Requests at its current size, up to 480 x 140px).
2. Below 1180px (phones and tablets): only today's one billboard. The sky boards SHALL not render at all, so they count no views.

#### H3. What they show

1. Each board SHALL show a pinned Request drawing, like today's billboard. The three boards SHALL show different drawings: today's board the first pinned drawing, board A the second, board B the third.
2. A board with no drawing SHALL show the same fallback as today's: the House_Card on at most one slot per page, else the "See all Requests" board card.
3. Each board SHALL count views like today's billboard, under its own slot name: `home-sky-a` and `home-sky-b`.

#### H4. Limits

1. No layout shift: each board keeps its fixed size while loading.
2. Each board SHALL have its own landmark label ("Billboard, sky left" and "Billboard, sky right"), so the page stays axe-clean.
3. Light and dark themes both look right.

## From home-legal-bottom

1. Below 1180 px, the Privacy, Terms, Refunds links show once, after the bottom billboard, left aligned.
2. At 1180 px and wider nothing changes: the links stay at the bottom left, and the invisible spacer under the Daily Dig button keeps its space.
3. The links keep the same pill, size, text and order.
4. Nothing else moves, except the space under the Daily Dig button closes below 1180 px.

## From home-sign-links

### Introduction

The three signs on the home hill (Daily Dig, Ghost Rooms, Doodle Requests) look clickable but are plain headings. Each sign becomes one link to its page. The look does not change.

### Requirements

1. WHEN a user clicks or taps anywhere on a sign THEN the app SHALL open its page: Daily Dig -> /daily, Ghost Rooms -> /rooms, Doodle Requests -> /board.
2. Each link's accessible name SHALL be the sign's title only.
3. The sign SHALL look the same as before: text, colours, tape, tilt and hover tilt. The text SHALL NOT turn blue or be underlined.
4. The pointer SHALL be a hand (cursor: pointer) over the sign.
5. WHEN a keyboard user tabs to a sign THEN it SHALL show the same focus ring (focusOutline) as the buttons.
6. Nothing else on the page SHALL change or move: buttons, village, notice board, dig tag, legal links.
7. Each sign SHALL be a tap target of at least 44 px at 320 px wide.
8. The sign SHALL keep data-no-scribble, so drawing never starts on it.
