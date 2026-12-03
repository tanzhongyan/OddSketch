import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makePlayer } from "../testing/room-fixtures";
import { PlayerRoster } from "./player-roster";

const html = (character: string) =>
  renderToStaticMarkup(
    <PlayerRoster
      players={[makePlayer({ id: "a", handle: "Ann", character })]}
      holderId={null}
      selfId={null}
      maxHearts={3}
    />,
  );

describe("PlayerRoster character", () => {
  it("shows each player's own character picture", () => {
    expect(html("sir-wiggles")).toContain('src="/cosmetics/sir-wiggles.svg"');
  });

  it("falls back to Blobby for an unknown character id", () => {
    expect(html("not-a-character")).toContain('src="/cosmetics/blobby.svg"');
  });
});
