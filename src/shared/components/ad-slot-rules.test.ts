import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  AD_SLOTS,
  HOUSE_CARD_HIDE_MS,
  isHouseCardDismissed,
  nextSlotView,
  SLOT_LABELS,
  SLOT_SHAPE_CLASSES,
  type SlotEvent,
  type SlotView,
} from "./ad-slot-rules";

const resolvingEventArb: fc.Arbitrary<SlotEvent> = fc.constantFrom(
  { type: "mount_empty" },
  { type: "impression_accepted" },
  { type: "missing_impression" },
);

const anyEventArb: fc.Arbitrary<SlotEvent> = fc.constantFrom(
  { type: "mount_empty" },
  { type: "impression_accepted" },
  { type: "missing_impression" },
  { type: "hide_house" },
);

describe("ad-slot-rules", () => {
  it("registers all required slot names with fixed shapes", () => {
    expect(AD_SLOTS).toEqual({
      "home-billboard": { shape: "wide" },
      "home-sky-a": { shape: "sky-wide" },
      "home-sky-b": { shape: "sky-small" },
      "daily-side": { shape: "tall" },
      "daily-bottom": { shape: "wide" },
      "daily-summary": { shape: "wide" },
      "board-wall": { shape: "wide" },
    });
  });

  it("gives the sky boards their fixed sizes and unique labels", () => {
    expect(SLOT_SHAPE_CLASSES["sky-wide"]).toBe("h-[160px] w-[320px]");
    expect(SLOT_SHAPE_CLASSES["sky-small"]).toBe("h-[140px] w-[180px]");
    expect(SLOT_LABELS["home-sky-a"]).toBe("Billboard, sky left");
    expect(SLOT_LABELS["home-sky-b"]).toBe("Billboard, sky right");
    const labels = Object.values(SLOT_LABELS);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("checks the 7-day dismissal deadline", () => {
    const now = 1_700_000_000_000;
    expect(isHouseCardDismissed(null, now)).toBe(false);
    expect(isHouseCardDismissed(now, now)).toBe(false);
    expect(isHouseCardDismissed(now - 1, now)).toBe(false);
    expect(isHouseCardDismissed(now + HOUSE_CARD_HIDE_MS, now)).toBe(true);
    expect(isHouseCardDismissed(Number.NaN, now)).toBe(false);
  });

  it("follows the state transition table", () => {
    const free = { houseFree: true, dismissed: false };
    const claimed = { houseFree: false, dismissed: false };
    const hidden = { houseFree: true, dismissed: true };

    expect(nextSlotView("waiting", { type: "mount_empty" }, free)).toBe("house");
    expect(nextSlotView("waiting", { type: "mount_empty" }, claimed)).toBe("board");
    expect(nextSlotView("waiting", { type: "mount_empty" }, hidden)).toBe("board");
    expect(nextSlotView("waiting", { type: "impression_accepted" }, free)).toBe("drawing");
    expect(nextSlotView("waiting", { type: "missing_impression" }, free)).toBe("house");
    expect(nextSlotView("waiting", { type: "missing_impression" }, claimed)).toBe("board");
    expect(nextSlotView("house", { type: "hide_house" }, free)).toBe("board");
    expect(nextSlotView("board", { type: "mount_empty" }, free)).toBe("board");
  });

  it("P5: ends in drawing, house or board, and never house when claimed or dismissed", () => {
    fc.assert(
      fc.property(
        resolvingEventArb,
        fc.array(anyEventArb, { maxLength: 10 }),
        fc.boolean(),
        fc.boolean(),
        (first, rest, houseFree, dismissed) => {
          const context = { houseFree, dismissed };
          let view: SlotView = nextSlotView("waiting", first, context);
          for (const event of rest) {
            view = nextSlotView(view, event, context);
          }
          expect(["drawing", "house", "board"]).toContain(view);
          if (!houseFree || dismissed) {
            expect(view).not.toBe("house");
          }
        },
      ),
    );
  });
});
