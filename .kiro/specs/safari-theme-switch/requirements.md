# Safari theme switch

## TL;DR

The home art stops using the live SVG wobble filter. The same wobble is baked into each shape's points, with the same noise and seed, so Safari has nothing slow to redraw on a theme switch. The theme switch then cross-fades in 200 ms.

## Why

Safari redraws `feTurbulence` + `feDisplacementMap` filters on the CPU (WebKit bugs 248601 and 287982), so switching dark/light on the home page waits on every wobbled shape. next-themes `disableTransitionOnChange` makes the swap abrupt.

## Requirements

- R1. No home element uses `home-wob` or `home-wob-land`. `WobbleFilter` and its render in `home-modes.tsx` are removed.
- R2. `src/features/home-hill/wobble.ts` ports the SVG 1.1 `feTurbulence` reference code (fractalNoise, 2 octaves, art: baseFrequency 0.035 seed 3, land: 0.03 seed 5) and moves each point by `-scale x (A − 0.5)` on x and y (art 2.4, land 4), in each SVG's own units. Paths are split into points about 2 units apart; M L H V C Q A Z, absolute and relative; circle, ellipse and rect become paths. Deterministic, no `Math.random`.
- R3. Every shape under the filter today is baked: sun and moon, cloud, kite, dig site, houses, hill crest lines, river, road. Shapes without the filter today stay as they are.
- R4. Kite sway, ghost bob, chimney smoke and the dark window glow are unchanged.
- R5. The sun and moon are baked first; headless Chrome shots before and after at 390 and 1440 px, light and dark, go to WeiShen before the rest is baked.
- R6. `setChoice` in `src/shared/components/theme-choice.ts` wraps the change in `document.startViewTransition` with `flushSync`, so the new class is on `<html>` before the callback returns. The fade is a 200 ms ease-out cross-fade. Under `prefers-reduced-motion: reduce`, or without `startViewTransition`, the switch is instant. `disableTransitionOnChange` stays.
- R7. No layout, colour, size or position change. No UI is removed except what R1 names.
- R8. Home page HTML growth, gzipped, stays under 20 KB.

## Sources

- SVG 1.1 filters: https://www.w3.org/TR/SVG11/filters.html
- Rough.js (hand-drawn shapes baked into paths): https://github.com/rough-stuff/rough/wiki
- View Transitions theme toggle: https://akashhamirwasia.com/blog/full-page-theme-toggle-animation-with-view-transitions-api/
- Support: https://caniuse.com/view-transitions (Safari 18+, Chrome 111+, Firefox 144+)
- Fade length: https://www.nngroup.com/articles/animation-duration/ (200-300 ms for full-screen changes)
