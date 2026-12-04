# Cosmetic art sharp: requirements

## Problem

On the profile page, cosmetic art looks pixelated. Every SVG in `public/cosmetics/` (53 files) declares `viewBox="0 0 64 64" width="96" height="96"` and uses an `feTurbulence` filter. The browser rasterises the filter at the declared 96 px, then the art is stretched to about 240 px (`ProfilePortrait` in `src/features/shop/components/cosmetic-scene.tsx`), so it blurs.

## Fix

Change only the root `<svg>` `width="96" height="96"` to `width="512" height="512"` in all 53 files. 512 equals `ITEM_ART_MAX_SIDE_PX`. Keep `viewBox`, the filter and every other byte the same.

## Requirements

- R1. All 53 SVGs in `public/cosmetics/` have root `width="512"` and `height="512"`. `viewBox` stays `0 0 64 64`.
- R2. No other change inside any SVG. The diff shows only those two attributes per file.
- R3. A unit test (vitest, under the shop feature's test folder, following the existing test conventions) reads every file in `public/cosmetics/*.svg` and asserts `width=512`, `height=512` and `viewBox` `0 0 64 64`. It runs in `make test-unit`.
- R4. The look does not change except sharper. The art keeps the same size on screen everywhere it is used (shop grid, item-art img, profile portrait).
- R5. No DB change, no migration, no code change outside the test. R6 is the one exception, below.
- R6. Thumbnails keep their old size. Every cosmetic thumbnail renders at the same box as with the 96 px files, within 0.5 px, on the profile, shop, inventory, picker and frame thumbnails. `item-art.tsx` and the item-card and inventory-grid callers may change for this only: the callers add `max-h-24` (96 px) so the height cap that the 96 px natural size gave is kept.
