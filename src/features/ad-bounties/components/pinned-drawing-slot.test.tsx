import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createFixtureRequestsPort } from "../lib/fixture-port";
import { fixturePinned } from "../testing/story-data";
import { PinnedDrawingSlot } from "./pinned-drawing-slot";

vi.mock("../hooks/use-requests-port", () => ({
  useRequestsPort: () => createFixtureRequestsPort(),
}));

const BANNED_ATTR_WORDS = /\b(ads?|banner|sponsors?)\b/i;

function extractAttributes(html: string): string[] {
  const attrs: string[] = [];
  for (const match of html.matchAll(/\b(?:class|id|data-[a-z0-9-]+)="([^"]*)"/gi)) {
    attrs.push(match[0]);
  }
  return attrs;
}

describe("PinnedDrawingSlot", () => {
  const sample = fixturePinned(1);

  it("renders a 4:3 wide pinned drawing with artist and requester lines", () => {
    const html = renderToStaticMarkup(
      <PinnedDrawingSlot slot="home-billboard" drawing={sample} supportHref="/sponsor" />,
    );
    expect(html).toContain('data-board-slot="home-billboard"');
    expect(html).toContain("w-[136px]");
    expect(html).toContain("h-[102px]");
    expect(html).toContain(sample.artistHandle);
    expect(html).toContain(sample.artistCharacter);
    expect(html).toContain(`Requested by`);
    if (sample.requesterName) expect(html).toContain(sample.requesterName);
    for (const attr of extractAttributes(html)) {
      expect(attr).not.toMatch(BANNED_ATTR_WORDS);
    }
  });

  it("renders a 4:3 tall pinned drawing for daily-side", () => {
    const html = renderToStaticMarkup(
      <PinnedDrawingSlot slot="daily-side" drawing={sample} supportHref="/sponsor" />,
    );
    expect(html).toContain('data-board-slot="daily-side"');
    expect(html).toContain("w-[268px]");
    expect(html).toContain("h-[201px]");
    expect(html).toContain(sample.artistHandle);
    for (const attr of extractAttributes(html)) {
      expect(attr).not.toMatch(BANNED_ATTR_WORDS);
    }
  });

  it("uses the wide pinned layout for the sky boards, not the tall one", () => {
    const html = renderToStaticMarkup(
      <PinnedDrawingSlot slot="home-sky-a" drawing={sample} supportHref="/sponsor" />,
    );
    expect(html).toContain('data-board-slot="home-sky-a"');
    expect(html).toContain("w-[136px]");
    expect(html).not.toContain("w-[268px]");
  });

  it("shows the drawing at 128x96 with the artist line under it in the 180x140 sky-small board", () => {
    const html = renderToStaticMarkup(
      <PinnedDrawingSlot slot="home-sky-b" drawing={sample} supportHref="/sponsor" />,
    );
    expect(html).toContain('data-board-slot="home-sky-b"');
    expect(html).toContain("h-[96px] w-[128px]");
    expect(html).not.toContain("w-[136px]");
    expect(html).toContain(sample.artistHandle);
    for (const attr of extractAttributes(html)) {
      expect(attr).not.toMatch(BANNED_ATTR_WORDS);
    }
  });

  it("renders the empty reserved AdSlot frame when drawing is null", () => {
    const html = renderToStaticMarkup(
      <PinnedDrawingSlot slot="home-billboard" drawing={null} supportHref="/sponsor" />,
    );
    expect(html).toContain('data-board-slot="home-billboard"');
    expect(html).toContain("Billboard");
    expect(html).not.toContain(sample.artistHandle);
  });
});
