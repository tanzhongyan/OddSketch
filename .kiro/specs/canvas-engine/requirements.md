# Requirements: canvas-engine

The shared drawing engine every pillar uses: the 320x240 canvas, palette, tools, the stroke format, the recorder, replay, the one drawing function, and the live-room stroke messages. This spec is the only owner of the stroke format. Other specs (daily-dig, ghost-rooms, ad-bounties, doodle-recognition) import its types and schemas and must not redefine them.

## Brainstorm record

The brainstorming skill asks the owner questions one at a time. This draft could not ask, so each question is answered from the project's own documents. Anything those documents do not decide is in "Open questions and assumptions" at the end, with a recommended default.

| Question the skill would ask       | Answer and source                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is this for, and who uses it? | One engine under three pillars (`docs/product/game-design.md` line 3): daily round, ghost-room turns, 30-second ad drawing. Frontend developer builds screens on it; daily-dig, ghost-rooms, ad-bounties and doodle-recognition consume its output.                                                                                |
| What is the stroke format?         | TRACKER T2 (Agreed): `{color: 0-15 palette index, size: pen size, points: [[x, y, t], ...]}`; x, y integers in 320x240; t = ms since drawing start; a drawing is a list of strokes; undo removes the last stroke, clear empties the list; saved drawings keep final strokes only.                                                  |
| How does the eraser work?          | TRACKER T2b (Agreed): a normal stroke in palette index 0, the paper colour. Pens use 1 to 15. No new stroke type. Paper is the same in both themes.                                                                                                                                                                                |
| What are the limits?               | TRACKER T2 (Agreed): 2000 points per stroke, 200 strokes per drawing, 128 KB per drawing, validated at the tRPC boundary.                                                                                                                                                                                                          |
| Which tools?                       | `docs/product/game-design.md` line 10: pen (thin, thick), eraser, clear, undo, 16 fixed colours. TRACKER T2: exactly two pen sizes, the eraser shares them.                                                                                                                                                                        |
| Which input devices?               | `docs/product/game-design.md` line 11: mouse, pen and touch through pointer events; no image upload, ever.                                                                                                                                                                                                                         |
| How is it drawn?                   | `docs/product/tech-stack.md` line 14: plain Canvas 2D, pointer events, Bresenham lines on an offscreen 320x240 buffer. TRACKER T2: one shared draw function for canvas, replay, server PNG and CNN input.                                                                                                                          |
| How does a replay behave?          | `docs/product/game-design.md` line 12: plays back in 2 to 3 seconds. Used by the billboard hover or long-press replay (line 105).                                                                                                                                                                                                  |
| How do live rooms carry strokes?   | TRACKER T7: a `stroke` WebSocket message to the Room Durable Object with ops points, end, undo, clear; late joiners get the strokes so far from the Durable Object. Batches go out every `STROKE_BATCH_MS` (default 100 ms, floor 50 ms; see [room-realtime-do](../room-realtime-do/requirements.md)).                                                                                                                                   |
| Keyboard and accessibility?        | `docs/product/experience.md` lines 87 to 88: B pen, E eraser, Z undo, 1 to 9 and 0 colours, Enter submit; every control keyboard reachable with an accessible name; the canvas has no text alternative beyond the AI guess. `docs/product/ui-brief.md` line 22: palette fixed across themes; only UI chrome must meet WCAG 2.2 AA. |
| Layout?                            | `docs/product/ui-brief.md` lines 32 to 36: canvas scales by whole numbers (1x, 2x, 3x); tool dock below the canvas on phones, left of it on desktop.                                                                                                                                                                               |

## Requirements

### Requirement 1: Canvas surface

**User story:** As a player on any device, I want a crisp pixel canvas that I can draw on with mouse, pen or finger, so that my doodle looks the same everywhere.

1. WHEN the canvas mounts THE SYSTEM SHALL keep the drawing in a 320x240 logical buffer and show it scaled by a whole number (1x, 2x, 3x or larger) that fits the container, with smoothing off.
2. WHEN the pointer is pressed on the canvas THE SYSTEM SHALL capture the pointer and record the position, whether the input is mouse, pen or touch.
3. WHILE the pointer is down THE SYSTEM SHALL prevent page scroll and browser gestures on the canvas.
4. WHEN a pointer position falls outside the canvas during a stroke THE SYSTEM SHALL clamp it to x 0 to 319 and y 0 to 239.
5. WHEN the pointer is cancelled (`pointercancel`) or lost THE SYSTEM SHALL end the current stroke as if the pointer were released.
6. THE SYSTEM SHALL map each position to logical integers by flooring `(clientX - left) / width * 320` and the matching y formula.
7. WHILE a stroke is in progress THE SYSTEM SHALL ignore pointers other than the primary one, so a second finger does not start or change a stroke.

### Requirement 2: Palette

**User story:** As a player, I want 16 fixed colours, so that my drawing reads the same in both themes.

1. THE SYSTEM SHALL define exactly 16 palette entries, indexed 0 to 15, in one constant used by every renderer.
2. THE SYSTEM SHALL use index 0 as paper and indexes 1 to 15 as pens (TRACKER T2b).
3. THE SYSTEM SHALL render the same 16 colours in the Daylight and Haunted themes.

### Requirement 3: Tools

**User story:** As a player, I want a pen, an eraser, undo and clear, so that I can fix mistakes.

1. THE SYSTEM SHALL offer exactly two pen sizes, thin and thick, and the eraser SHALL offer the same two sizes.
2. WHEN the eraser tool is active THE SYSTEM SHALL record strokes with colour index 0 and no other stroke field or type (TRACKER T2b).
3. WHEN the eraser tool is selected THE SYSTEM SHALL keep the last pen colour so that switching back to the pen restores it.
4. WHEN the player activates undo and no pointer is down THE SYSTEM SHALL remove the last stroke from the drawing.
5. WHEN the player activates clear and no pointer is down THE SYSTEM SHALL empty the stroke list.
6. WHEN the stroke list is empty THE SYSTEM SHALL show undo and clear as disabled.
7. THE SYSTEM SHALL start with the pen tool, thin size and palette index 1.

### Requirement 4: Stroke format

**User story:** As a developer on another pillar, I want one stroke format, so that daily, rooms and ads store and replay drawings the same way.

1. THE SYSTEM SHALL represent a stroke as `{color, size, points}` where `color` is an integer 0 to 15, `size` is one of the two pen sizes, and `points` is a list of `[x, y, t]` integers.
2. THE SYSTEM SHALL represent a drawing as a list of strokes in draw order.
3. THE SYSTEM SHALL keep x in 0 to 319, y in 0 to 239, and t as milliseconds since the start of the drawing, never negative and never decreasing along a stroke or across strokes.
4. WHEN a drawing is saved THE SYSTEM SHALL store the final stroke list only, so undone and cleared strokes are gone.
5. THE SYSTEM SHALL export the types and zod schemas for the format from `~/features/canvas-engine`, and other specs SHALL import them from there.

### Requirement 5: Drawing limits

**User story:** As the operator, I want hard limits on drawings, so that nobody can store or replay an oversized one.

1. THE SYSTEM SHALL reject a stroke with more than 2000 points.
2. THE SYSTEM SHALL reject a drawing with more than 200 strokes.
3. THE SYSTEM SHALL reject a drawing whose JSON encoding is larger than 128 KB (131072 bytes).
4. THE SYSTEM SHALL accept any drawing that is within all three limits and otherwise valid.
5. WHEN a drawing arrives at a tRPC procedure THE SYSTEM SHALL validate it with the shared drawing schema at the boundary, in one place, so the limits can change in one edit (TRACKER T2).
6. WHILE recording THE SYSTEM SHALL stop adding points to a stroke at 2000 points, SHALL refuse to start a stroke at 200 strokes, and SHALL refuse to start or extend a stroke that would pass 128 KB, so that the recorder never produces a drawing the server rejects.
7. WHEN the recorder refuses input because of a limit THE SYSTEM SHALL report which limit (points, strokes or size) to the caller so the screen can tell the player to undo or clear.

### Requirement 6: Recorder

**User story:** As a player, I want my drawing recorded as I draw, so that it can be replayed and submitted.

1. WHEN a stroke begins THE SYSTEM SHALL record the first point `[x, y, t]` with t taken from a monotonic clock minus the drawing start.
2. THE SYSTEM SHALL set the drawing start at the first stroke begun on an empty drawing (fresh, or after clear), and SHALL keep it after undo while strokes remain.
3. WHEN a new position equals the previous point's x and y THE SYSTEM SHALL not add a point.
4. WHEN a pointer move reports coalesced events THE SYSTEM SHALL record each one in order.
5. WHEN a stroke ends THE SYSTEM SHALL close it and a single click SHALL produce a one-point stroke that draws a dot.
6. WHEN the clock reads more than 600000 ms (`LIMITS.maxT`) after the drawing start THE SYSTEM SHALL record t as 600000, so a long session still produces a valid drawing (A4, R5.6).
7. WHEN a stroke begins while another is still open THE SYSTEM SHALL end the open stroke first.

### Requirement 7: One shared drawing function

**User story:** As a developer, I want one rasteriser, so that canvas, replay, server image and CNN input can never disagree.

1. THE SYSTEM SHALL implement one Bresenham line function and one stroke rasteriser, both pure and independent of DOM, React and Node APIs.
2. THE SYSTEM SHALL use that rasteriser for the on-screen canvas, replay, server PNG rendering and the CNN input buffer, and no other module SHALL implement line drawing.
3. THE SYSTEM SHALL draw a stroke by connecting consecutive points with Bresenham lines and stamping a square brush of the stroke's size at every line pixel, clipped to the canvas.
4. WHEN a stroke has one point THE SYSTEM SHALL stamp the brush once.
5. THE SYSTEM SHALL draw strokes in list order so that a later stroke, including an eraser stroke, overwrites an earlier one.
6. WHEN the same drawing is rasterised twice THE SYSTEM SHALL produce identical buffers.

### Requirement 8: Replay

**User story:** As a viewer, I want to watch a drawing being drawn again, so that billboard and result screens feel alive.

1. WHEN a replay plays THE SYSTEM SHALL draw the strokes in recorded order and timing, scaled so the whole replay takes between 2000 and 3000 ms.
2. WHEN the recorded duration is between 2000 and 3000 ms THE SYSTEM SHALL play it at real speed.
3. WHEN the recorded duration is outside that range THE SYSTEM SHALL scale it linearly to the nearest bound.
4. WHEN the replay reaches the end THE SYSTEM SHALL show exactly the pixels of the final drawing.
5. WHEN the user prefers reduced motion THE SYSTEM SHALL show the final drawing at once instead of animating, unless the viewer presses a replay control.
6. WHEN the drawing has no strokes THE SYSTEM SHALL show a blank paper canvas and finish immediately.

### Requirement 9: Live-room messages

**User story:** As the ghost-rooms developer, I want ready-made stroke messages and a receiver, so that viewers see the drawer's canvas live.

1. THE SYSTEM SHALL define four message payloads: `points`, `end`, `undo` and `clear` (TRACKER T7), each with a sequence number that rises by one per message.
2. WHEN the drawer is drawing THE SYSTEM SHALL send the points gathered since the last send as one `points` message every `STROKE_BATCH_MS` (default 100 ms, floor 50 ms), and SHALL send nothing for an interval with no new points.
3. WHEN a stroke ends THE SYSTEM SHALL flush pending points, then send `end`.
4. WHEN the drawer undoes or clears THE SYSTEM SHALL send `undo` or `clear`.
5. THE SYSTEM SHALL carry the colour and size in every `points` message so a receiver can open a stroke from any batch.
6. WHEN a receiver applies the messages in sequence order THE SYSTEM SHALL rebuild exactly the drawer's stroke list.
7. WHEN a receiver sees a sequence number that is not the next expected one THE SYSTEM SHALL report a gap or a stale message and not apply it, so the room layer can request a sync from the Room Durable Object (TRACKER T7).
8. THE SYSTEM SHALL treat incoming messages as untrusted: a message that fails the schema, or would break a drawing limit, SHALL be rejected without changing the receiver's drawing. The same holds for the reset in criterion 9: its stroke list is untrusted until it has passed `validateDrawing`.
9. THE SYSTEM SHALL provide a way to reset a receiver to a full stroke list and sequence number, for late joiners. The reset trusts its typed input: callers holding network data (ghost-rooms types the `sync_reply` strokes as `unknown`) SHALL run `validateDrawing` on the strokes first and SHALL pass `nextSeq` as an integer of at least 0, and SHALL NOT reset on a failed check.

### Requirement 10: Pixels for recognition

**User story:** As the doodle-recognition developer, I want the drawing as an `ImageData`, so that I can crop and downsample it without writing an adapter.

1. THE SYSTEM SHALL provide `strokesToImageData(strokes)` returning a 320x240 `ImageData` for `recognizeDoodle(strokesToImageData(strokes))`; no other spec writes an adapter.
2. THE SYSTEM SHALL paint a pixel as ink when its final palette index is not 0, and as background when it is 0, so erased pixels are background.
3. THE SYSTEM SHALL by default paint ink white (`255,255,255,255`) on a black background (`0,0,0,255`), fully opaque, flattening every pen colour to the same ink value; doodle-recognition has the final say on this convention after spike S1, and `strokesToImageData` accepts an `invert` option so it can change without touching the rasteriser.
4. THE SYSTEM SHALL build the image with the shared rasteriser (requirement 7).

### Requirement 11: Keyboard, touch and accessibility

**User story:** As a player using a keyboard, a phone or assistive technology, I want the tools to be usable, so that I can play.

1. WHEN the focus is not in a text field THE SYSTEM SHALL map B to the pen, E to the eraser, Z to undo, and 1 to 9 and 0 to colours (see Assumption A6).
2. WHILE the focus is in an input, textarea or editable element (for example room chat) THE SYSTEM SHALL ignore these shortcuts.
3. THE SYSTEM SHALL make every tool, size and swatch a keyboard-focusable control with an accessible name, and SHALL expose selected state (`aria-pressed` or radio semantics).
4. THE SYSTEM SHALL give each swatch a colour name as its accessible name.
5. THE SYSTEM SHALL give touch controls a target of at least 44x44 CSS px (Assumption A7).
6. THE SYSTEM SHALL not offer a text alternative for the drawing itself; the canvas is hidden from assistive technology and the AI guess carries the meaning (`docs/product/experience.md` line 88).
7. WHEN focus is on a tool-dock control THE SYSTEM SHALL show a visible focus indicator that meets WCAG 2.2 AA.

### Requirement 12: Frontend contract

**User story:** As the frontend developer, I want a small, typed API, so that I can build screens before the engine is finished.

1. THE SYSTEM SHALL export everything listed in `design.md` under "Frontend contract" from `src/features/canvas-engine/index.ts` (planned).
2. THE SYSTEM SHALL keep the rasteriser, schemas, recorder, replay timeline, batcher and receiver free of React and DOM imports so they run in the Node unit-test project and on the server.
3. THE SYSTEM SHALL render the live canvas, replay and read-only views from the same stroke list type, so any stroke list from storage or a room message can be displayed.

## Not doing

- Server PNG encoding itself, storing drawings in Postgres, tRPC procedure wiring (`daily.submit`, `ads.submit`), rate limits (`limits.<class>` in `src/server/api/rate-limit.ts`) and schema: those belong to daily-dig, ad-bounties and platform. This spec provides the schema and `rasterizeStrokes`.
- Cropping and downsampling to 28x28, the model, and `recognizeDoodle`: doodle-recognition (TRACKER T1).
- WebSocket setup, the Room Durable Object's relay, sync request and reply transport: [room-realtime-do](../room-realtime-do/requirements.md) and ghost-rooms. This spec defines the payloads only.
- Cosmetic pens such as Rainbow, Glow and Bone (`docs/product/game-design.md` lines 10 and 126), timers and countdowns, image upload, flood fill, shapes, zoom, text.

## Open questions and assumptions

### Open questions

Each has a recommended default that the design uses until answered.

- **Q1. Which 16 colours?** No document lists them; the mockups in `docs/product/design/demos/` show scene colours only. Default: the palette in `design.md` (index 0 paper `#f4ead2` and ink `#1d1b2e` from the `dir-1.html` doodle, the rest chosen so that every pen 1 to 15 has at least 3:1 WCAG contrast against paper; no near-invisible pens). Held in one constant so a change touches one line. Changing it later recolours old drawings but breaks none (stored as indices).
- **Q2. What are the two pen widths?** Decided in the cross-spec review: thin = 2 logical px, thick = 5 logical px, stored in `size` as the pixel width (2 or 5). Spike S1 may tune the widths; they are held in one constant (`PEN_SIZES`) and the schema literal, so a change touches those two places.
- **Q3. Keys for pens 11 to 15?** `docs/product/experience.md` gives 1 to 9 and 0, which is 10 keys for 15 pens. Default: 1 to 9 select pens 1 to 9, 0 selects pen 10, and pens 11 to 15 are reached by clicking or by arrow keys inside the swatch group.
- **Q4. (resolved) Handoff to doodle-recognition.** Decided in the cross-spec review: canvas-engine exports `strokesToImageData(strokes): ImageData` (R10), default white ink on black, final say to doodle-recognition after spike S1. Callers do `recognizeDoodle(strokesToImageData(strokes))`.
- **Q5. How do cosmetic pens fit?** Rainbow Pen is an unlockable cosmetic, but a stroke has one colour index. Default: out of scope and the format does not change; a later spec may emit one normal stroke per colour change, which spends the 200-stroke budget.
- **Q6. Is a longest drawing time needed?** Daily is 20 s and ads 30 s (`docs/product/ui-brief.md`, `experience.md`), but timers are not this spec's job. Default: no time cap in the schema except t at most 600000 (10 minutes), see A4.

### Assumptions

- **A1. Square brush.** The brush is a square of `size` x `size` stamped on every Bresenham pixel, with the centre at offset `floor((size - 1) / 2)`, because the look is aliased and pixel-crisp (A10 in `docs/product/decisions.md`). A round brush would need a second shape rule shared by four consumers.
- **A2. Size encoding.** `size` is the pixel width, so the schema is `2 | 5` (spike S1 may tune the widths). The alternative, an enum 0/1, would hide the width in a constant that every consumer must know.
- **A3. Stored encoding.** A saved drawing is the JSON of the stroke list, and the 128 KB limit is the UTF-8 byte length of `JSON.stringify(strokes)`. At about 16 bytes per point this is roughly 8000 points, so the size cap binds before 200 x 2000 points would.
- **A4. Time rules.** t is a non-negative integer, non-decreasing across the whole drawing, capped at 600000 ms (the recorder clamps, R6.6). The drawing start is the first begun stroke on an empty drawing (R6.2).
- **A5. Duplicate points are dropped** by the recorder to save bytes (R6.3); the schema still accepts them.
- **A6. Shortcut scope.** Shortcuts are active while the canvas page is focused and not in a text field; Enter to submit belongs to the screen, not the engine.
- **A7. Touch target 44x44 CSS px**, stricter than the WCAG 2.2 AA minimum of 24 px, because players draw with thumbs.
- **A8. Sequence numbers.** Every live op carries `seq`, starting at 0 for each fresh canvas (new turn) and rising by 1. T7 does not name `seq`; it is added here to detect a lost message, and the room layer decides when to start a new canvas.
- **A9. Replay timing.** A recorded duration D outside 2000 to 3000 ms is scaled linearly, so idle gaps scale too. A drawing with D = 0 (one dot) shows in one frame.
- **A10. Barrel import.** Server code imports the pure modules through `~/features/canvas-engine`; the client components in the same barrel are marked `"use client"` and never run on the server.
