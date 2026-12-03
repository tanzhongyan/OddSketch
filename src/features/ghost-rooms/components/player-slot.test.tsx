import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makePlayer } from "../testing/room-fixtures";
import { PlayerSlot } from "./player-slot";

const html = (character: string) =>
  renderToStaticMarkup(<PlayerSlot player={makePlayer({ id: "a", handle: "Ann", character })} />);

describe("PlayerSlot character", () => {
  it("shows the player's own character picture", () => {
    expect(html("lil-cloud")).toContain('src="/cosmetics/lil-cloud.svg"');
  });

  it("falls back to Blobby for an unknown character id", () => {
    expect(html("not-a-character")).toContain('src="/cosmetics/blobby.svg"');
  });
});
