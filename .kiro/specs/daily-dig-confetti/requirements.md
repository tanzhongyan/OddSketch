# Daily Dig confetti

## Intent

The end-screen confetti should feel like a real celebration. It bursts from the depth number, fills the space around it, and a big day feels bigger.

## Goals

- The burst starts at the depth number at every screen width.
- A more explosive burst: full circle, a ring, two waves, bigger bits.

## Non-goals

- When confetti plays does not change: only when the count-up ends on its own and the depth is above 0.

## Anti-goals

- Confetti that takes a tap, lags in Safari, gets cut off by its column, or plays under reduced motion.

## Requirements

### 1. Origin

As a player, I want the confetti to burst from my depth number, so the celebration points at my result.
1.1 WHEN the confetti plays THE SYSTEM SHALL start every main-wave and second-wave bit and the ring at the centre of the anchor element (the depth number).
1.2 WHEN the viewport is from 320 px to 2560 px wide THE SYSTEM SHALL keep that origin on the number.
1.3 IF no anchor is given THEN THE SYSTEM SHALL keep today's in-column origin, so existing callers still work.

### 2. Burst

2.1 THE SYSTEM SHALL send main-wave bits out at angles spread over the full 360 degrees.
2.2 WHEN the viewport is 700 px wide or more THE SYSTEM SHALL keep each bit's peak distance at or under 300 px; below 700 px, at or under 150 px.
2.3 THE SYSTEM SHALL make each bit fall and fade out after its peak, with the whole burst done within 1600 ms.

### 3. Ring

3.1 WHEN the confetti plays THE SYSTEM SHALL show one thin ring that grows from the number's centre and fades out within 400 ms.

### 4. Waves

4.1 THE SYSTEM SHALL make the main wave confettiCount bits: 70 to 100 on a normal day.
4.2 THE SYSTEM SHALL start a second wave of 25 to 35 bits 150 ms after the main wave, from the same origin.

### 5. Bits

5.1 THE SYSTEM SHALL draw bits as squares of 10 to 16 px and strips of 3 to 4 px by 10 to 16 px, in the six tier colours.

### 6. Big day

6.1 WHEN a round reached moonstone OR beatPercent is 90 or more THE SYSTEM SHALL double the main wave, capped at 200 bits.
6.2 WHEN it is a big day THE SYSTEM SHALL fire two cannons of 30 to 40 bits each, from the bottom-left and bottom-right corners of the viewport, angled up and inward.
6.3 WHEN it is not a big day THE SYSTEM SHALL fire no cannons.

### 7. Safety

7.1 THE SYSTEM SHALL keep the confetti layer aria-hidden and pointer-events none.
7.2 IF reduced motion is on THEN THE SYSTEM SHALL render no bits, ring or cannons.
7.3 THE SYSTEM SHALL animate only transform and opacity.
7.4 WHEN an anchor is given THE SYSTEM SHALL draw the confetti on a fixed full-viewport layer, so no column clips it.
7.5 WHEN the total depth is 0 THE SYSTEM SHALL play no confetti.

### 8. Same pattern each day

8.1 For the same seed, count and options THE SYSTEM SHALL produce the same bits.
