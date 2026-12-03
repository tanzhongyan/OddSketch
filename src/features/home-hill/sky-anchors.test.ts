import { describe, expect, it } from "vitest";
import { skyBoardPositions } from "./sky-anchors";

// Sign, title and kite boxes measured at 1440px with live rooms (CSS px, relative to the page).
const at1440WithRooms = {
  ghostRooms: { x: 543, y: 136, w: 479, h: 141 },
  daily: { x: 39, y: 275, w: 482, h: 143 },
  doodle: { x: 1041, y: 114, w: 355, h: 160 },
  title: { x: 116, y: 36, w: 636, h: 42 },
  kite: { x: 831, y: 28, w: 96, h: 136 },
};

// Positions are wrapper positions: the board sits 9 px in (3 px border + 6 px wood padding).
describe("skyBoardPositions", () => {
  it("puts board A left of the Ghost Rooms sign and above the Daily Dig sign", () => {
    const { a } = skyBoardPositions(at1440WithRooms);
    // Board 320 x 160, 15 px clear of each sign.
    expect(a.left).toBe(543 - 15 - 320 - 9);
    expect(a.top).toBe(275 - 15 - 160 - 9);
  });

  it("moves board A right of the Daily Dig sign when the title would otherwise clip it", () => {
    const at1700NoRooms = {
      ghostRooms: { x: 597, y: 275, w: 517, h: 146 },
      daily: { x: 47, y: 191, w: 518, h: 147 },
      doodle: { x: 1213, y: 120, w: 440, h: 143 },
      title: { x: 116, y: 36, w: 636, h: 48 },
      kite: { x: 1000, y: 28, w: 96, h: 136 },
    };
    const { a } = skyBoardPositions(at1700NoRooms);
    // Top clamps to 15 px under the title (84 + 15 = 99).
    expect(a.top).toBe(99 - 9);
    // Board is clear of the Daily Dig sign's right edge (47 + 518 + 15 = 580).
    expect(a.left).toBe(580 - 9);
  });

  it("keeps board A in place when only its bottom edge sits under the Daily Dig sign", () => {
    const at1440NoRooms = {
      ghostRooms: { x: 543, y: 358, w: 479, h: 141 },
      daily: { x: 43, y: 274, w: 482, h: 143 },
      doodle: { x: 1041, y: 114, w: 355, h: 160 },
      title: { x: 116, y: 36, w: 636, h: 74 },
      kite: { x: 831, y: 28, w: 96, h: 136 },
    };
    const { a } = skyBoardPositions(at1440NoRooms);
    // The drawing (15 px in, 29 px down) ends above the Daily Dig sign, so A keeps its left edge.
    expect(a.left).toBe(543 - 15 - 320 - 9);
  });

  it("puts board B right of the Kite, above the first sign on the right", () => {
    const { b } = skyBoardPositions(at1440WithRooms);
    expect(b.left).toBe(831 + 96 + 15 - 9);
    // Drawing sits 9 px into the board and ends 105 px down, so it clears the higher sign top (113)
    // by the 107 px offset.
    expect(b.top).toBe(Math.min(136, 114) - 107 - 9);
  });

  it("moves with the signs when they move", () => {
    const moved = {
      ...at1440WithRooms,
      ghostRooms: { ...at1440WithRooms.ghostRooms, x: 600, y: 325 },
      daily: { ...at1440WithRooms.daily, y: 460 },
    };
    const { a, b } = skyBoardPositions(moved);
    expect(a.left).toBe(600 - 15 - 320 - 9);
    expect(a.top).toBe(460 - 15 - 160 - 9);
    expect(b.top).toBe(Math.min(325, 114) - 107 - 9);
  });
});
