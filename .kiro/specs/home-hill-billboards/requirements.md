# Home hill billboards: requirements

## Introduction

On laptops and monitors the home hill gets a row of 3 billboards standing on the grass, above the three signs. Phones and tablets keep today's layout. The Doodle Requests notice board stays. All cork boards get longer legs.

## Requirements

1. AT viewport widths of 1180 px and wider the home page SHALL show a row of 3 billboards on the hill, on the green grass of the far hill, below the hill line, with the board tops allowed to cross the hill line, above the three signs.
2. Hill board 1 (left) SHALL be today's home billboard exactly as it looks now (slot home-billboard: dashed frame, Billboard tag, same content rules). It gets no cork frame and no legs.
3. Hill boards 2 and 3 SHALL be copies of the Doodle Requests notice board frame (CorkBoard: wood frame, dark outline, two posts) with a billboard slot inside (home-hill-2, home-hill-3).
4. The three slots SHALL be filled in order: pinned drawing 1, 2, 3 from billboard.pinned; an empty slot falls back as today (the "Keep OddSketch free" house card at most once per page, else the Requests card).
5. BELOW 1180 px the hill row SHALL NOT show and its slots SHALL NOT mount or count views. The bottom home billboard SHALL stay exactly as now.
6. AT 1180 px and wider the bottom home billboard SHALL NOT show or mount, because it is hill board 1.
7. The cork posts of the notice board and of hill boards 2 and 3 SHALL show about 70 px below the frame (2.5x today's 28 px). Nothing else on the notice board changes.
8. The row SHALL work at 1180, 1280, 1440, 1536, 1700, 1920 and 2560 px: no board overlaps the title, subtitle, kite, sun, clouds or the three signs; each board is 300 to 480 px wide; at very wide sizes the row stays centred and does not stretch.
9. The kite, sun and clouds SHALL NOT move or resize. The signs, village, buttons and notice board only move down by the row's height.
10. No existing UI element SHALL be removed or hidden, apart from the bottom billboard at 1180 px and wider.
11. Each slot SHALL count its own views (impressions) as today's billboard does.
12. The page SHALL NOT jump when it loads: the row's space is reserved on the server render at 1180 px and wider.
