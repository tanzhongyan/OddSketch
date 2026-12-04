# Home hill billboards: requirements

## Introduction

On laptops and monitors, the bottom of the home page gets a row of 3 billboards standing on grass. Everything above that row stays exactly where it is today. Phones and tablets keep today's layout. All cork boards get longer legs.

## Requirements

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
