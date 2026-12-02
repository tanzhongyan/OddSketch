import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdSlot } from "./ad-slot";
import { AD_SLOTS, SLOT_LABELS, SLOT_SHAPE_CLASSES, type SlotName } from "./ad-slot-rules";
import { BillboardCard } from "./crayon/billboard-card";

const BANNED_ATTR_WORDS = /\b(ads?|banner|sponsors?)\b/i;

function extractAttributes(html: string): string[] {
  const attrs: string[] = [];
  for (const match of html.matchAll(/\b(?:class|id|data-[a-z0-9-]+)="([^"]*)"/gi)) {
    attrs.push(match[0]);
  }
  return attrs;
}

describe("AdSlot server frame", () => {
  const slotNames = Object.keys(AD_SLOTS) as SlotName[];

  it.each(slotNames)(
    "reserves the registry size for %s with zero banned words in class, id or data attributes",
    (slot) => {
      const html = renderToStaticMarkup(
        <AdSlot slot={slot} drawing={null} supportHref="/sponsor" />,
      );
      const shape = AD_SLOTS[slot].shape;
      expect(html).toContain(`data-board-slot="${slot}"`);
      expect(html).toContain(`aria-label="${SLOT_LABELS[slot]}"`);
      for (const token of SLOT_SHAPE_CLASSES[shape].split(" ")) {
        expect(html).toContain(token);
      }
      expect(html).toContain("Billboard");

      const attrs = extractAttributes(html);
      expect(attrs.length).toBeGreaterThan(0);
      for (const attr of attrs) {
        expect(attr, `attribute must not contain banned words: ${attr}`).not.toMatch(
          BANNED_ATTR_WORDS,
        );
      }
    },
  );

  it("renders House_Card as a link when supportHref is set and plain text when null", () => {
    const linked = renderToStaticMarkup(
      <BillboardCard shape="wide" supportHref="/sponsor" onHide={() => {}} />,
    );
    expect(linked).toContain('href="/sponsor"');
    expect(linked).toContain("See supporter gifts");
    expect(linked).toContain('aria-label="Hide for a week"');

    const plain = renderToStaticMarkup(
      <BillboardCard shape="tall" supportHref={null} onHide={() => {}} />,
    );
    expect(plain).not.toContain('href="/sponsor"');
    expect(plain).not.toContain("See supporter gifts");
    expect(plain).toContain("The billboard keeps");
    expect(plain).toContain("Supporters get an exclusive cosmetic.");
  });
});
