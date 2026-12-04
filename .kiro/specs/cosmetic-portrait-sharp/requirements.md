# Cosmetic portrait sharp in Safari

## Problem

In Safari the profile portrait's frame and character look blurry. The tool image is sharp.

Cause: in `src/features/shop/components/cosmetic-scene.tsx`, `Portrait` wraps the frame and character `<image>` elements in `<g transform="translate(x y) scale(size/64)">`. The images have small local sizes (64 and 42 units). WebKit rasterises an SVG `<image>` at its local size before the parent scale, then stretches the bitmap. The tool `<image>` has its full size (130 units) with only a rotate, so it is sharp.

## Requirements

R1. `Portrait` has no `scale()` transform. Every rect and `<image>` in it gets its final x, y, width and height in the parent's units (each 64-unit value times size/64, offset by x and y).

R2. The drawn position and size of the chip rect, character and frame stay identical (within 0.5 px) in `ProfilePortrait` (size 240) and `TryOnScene` (size 62).

R3. Nothing else changes: no other element, colour, class, label, file or picture changes. Do not remove or hide anything.

R4. No database change.
