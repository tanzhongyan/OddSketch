import { describe, expect, it } from "vitest";
import { BOARD_COPY } from "./index";

const words = (text: string) => text.trim().split(/\s+/).length;
const screens = ["board", "request", "draw", "vote"] as const;

describe("Board copy", () => {
  it.each(screens)("%s leads with a short headline, one line and at most 4 steps", (screen) => {
    const intro = BOARD_COPY[screen];
    expect(words(intro.headline)).toBeLessThanOrEqual(8);
    expect(words(intro.lead)).toBeLessThanOrEqual(20);
    expect(intro.steps.length).toBeGreaterThan(0);
    expect(intro.steps.length).toBeLessThanOrEqual(4);
  });

  it("keeps every voting rule players rely on", () => {
    const rules = BOARD_COPY.vote.steps.join(" ");
    expect(rules).toContain("never see your own drawing or the same pair twice");
    expect(rules).toContain("Steady wins rank higher than lucky ones");
    expect(rules).toContain("same side voids your votes");
    expect(rules).toMatch(/earns \d+ points when the Request closes, up to \d+ a day/);
  });

  it("uses touch-neutral wording and never says hover", () => {
    const text = JSON.stringify(BOARD_COPY).toLowerCase();
    expect(text).not.toMatch(/\bhover/);
    expect(BOARD_COPY.pinnedNote).toContain("Tap or click");
    expect(BOARD_COPY.vote.lead).toContain("Tap or click");
  });

  it("keeps player copy free of the sponsor words", () => {
    const { advertiser: _advertiser, ...player } = BOARD_COPY;
    expect(JSON.stringify(player).toLowerCase()).not.toMatch(
      /\b(ads?|advert|sponsor|brand|bounty)\b/,
    );
  });

  it("sends advertisers to the advertiser section on /sponsor", () => {
    expect(BOARD_COPY.advertiser).toMatchObject({
      title: "Put your brand on the board",
      action: "Partner with us",
      href: "/sponsor#advertise",
    });
  });
});
