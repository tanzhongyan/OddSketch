# Tasks

UI: dispatch with model opus.

- [x] 1 Three icon directions; choose one; SVG favicon with light and dark, ICO, PNG 192 and 512 (maskable), Apple icon, manifest.
  - Chosen: A, crayon swoosh. A purple crayon (`scribble-1`) with a lilac wrapper draws a wave and stops on it; it turns pumpkin with cream ink under `prefers-color-scheme: dark`, and raster files carry a paper halo. It is one silhouette that fills the 16 px square, so it reads as a crayon in a tab and on Google's white and dark results.
  - Rejected: B, notebook tile (crayon on a framed paper square). It was the most legible frame, but it looked like any app tile and shrank the crayon to 60% at 16 px. Its paper square lives on as the Apple and maskable icon background.
  - Rejected: C, pencil drawing the ghost. It was the most on-brand idea, but at 16 px the ghost outline and the pencil merged into one blob.
  - Source: `src/shared/brand/icon.ts`; `make icons` renders `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` and `public/icon-*.png`.
- [x] 2 `WebSite` JSON-LD, stable logo PNG; Search Console verification by DNS TXT on a Domain property (owner step in OPERATIONS.md).
- [x] 3 Share card redesign with game imagery and safe area; room invite and Daily result cards.
  - Daily result links are `/daily?depth=<metres>`; the card is `/daily/card?depth=<metres>`, clamped to 490 m.
- [x] 4 Tests and shots; `make verify`.
