# Daily Dig: no line jump, faster bury (requirements)

Problem: (1) On the Daily Dig drawing screen (700 px and wider) the canvas moves up mid-stroke when the Ghost's first guess appears, so the line jumps. (2) Burying a dig takes about 2.8 s, mostly about 20 one-by-one database trips.

## R1 Canvas never moves while drawing

1. While a round is being drawn, the canvas SHALL keep the same size and position when the guess bubble appears, changes or goes away, and when the power-up status line appears.
2. The guess bubble SHALL keep its space while empty (invisible, not removed from layout).
3. The controls row under the canvas SHALL have a fixed height at 700 px and wider, so a wrap inside it never resizes the canvas.
4. Nothing on screen is removed. The bubble text, button, power-up slot and status look the same once shown.
5. Screen readers SHALL NOT read the empty bubble (it stays aria-hidden while empty; the status region is unchanged).
6. Ghost Rooms uses the same bubble and SHALL NOT change in this fix.

## R2 Burying returns faster with the same result

1. For a new round, submitDaily SHALL build the Result from values it already holds and SHALL NOT read back: the day's rows a second time, the streak a second time, the 2 points-ledger rows, or the saved row.
2. points.depth SHALL be the points really credited (earnPlayPoints `credited`), so the daily cap still shows right. points.streakBonus likewise.
3. The Result SHALL be identical to what resultFromRow returns for that saved row, in every case.
4. A repeat send of the same round (insert conflict) SHALL still return resultFromRow of the saved row, as today.
5. No change to the contract, the UI, the points code, or what is saved.

## Not doing

- Moving the Supabase region (needs the friend's region; separate).
- Ghost Rooms bubble, leave-room fix (issue 4).
