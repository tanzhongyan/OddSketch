# Requirements: Sky billboards on the home hill

Agreed with WeiShen on 2026-12-03, from his sketch `/Users/sklo/.kiro/crew/uploads/2320ced892984ea2a4e38e0770bc9ad1_pasted-image-20261203-162316756.png` (pink and orange crayon boxes in the sky).

## Introduction

The home hill has one billboard, under Doodle Requests. WeiShen wants two more, standing in the sky on posts, as in his sketch. They must not be big enough to cover the page.

## Requirements

### H1. Two sky billboards (wide screens only)

1. From 1180px wide, the home page SHALL show two billboards in the sky, each a wooden board on two crayon posts, in the house style of the Doodle Requests notice board.
2. Sky board A (the bigger one) SHALL sit in the middle of the sky above Ghost Rooms, between the title and the kite, 320 x 160px, with its posts going down behind the Ghost Rooms sign.
3. Sky board B (the smaller one) SHALL sit above the gap between the Ghost Rooms and Doodle Requests signs, 180 x 140px, with its posts going down into that gap.
4. The boards SHALL never cover a mode sign, a button, the title or the sun. The kite SHALL move left or right so it does not overlap board A.
5. Scribbling on the sky SHALL keep working around the boards; a scribble SHALL not start on a board.

### H2. Count by screen

1. From 1180px wide: three billboards (board A 320 x 160px, board B 180 x 140px, and today's one under Doodle Requests at its current size, up to 480 x 140px).
2. Below 1180px (phones and tablets): only today's one billboard. The sky boards SHALL not render at all, so they count no views.

### H3. What they show

1. Each board SHALL show a pinned Request drawing, like today's billboard. The three boards SHALL show different drawings: today's board the first pinned drawing, board A the second, board B the third.
2. A board with no drawing SHALL show the same fallback as today's: the House_Card on at most one slot per page, else the "See all Requests" board card.
3. Each board SHALL count views like today's billboard, under its own slot name: `home-sky-a` and `home-sky-b`.

### H4. Limits

1. No layout shift: each board keeps its fixed size while loading.
2. Each board SHALL have its own landmark label ("Billboard, sky left" and "Billboard, sky right"), so the page stays axe-clean.
3. Light and dark themes both look right.
