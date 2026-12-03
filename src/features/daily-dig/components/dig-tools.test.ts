import { describe, expect, it } from "vitest";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { BREAK_QUIRKS, digToolFor } from "./dig-tools";

const WOBBLE_SPADE = {
  id: "wobble-spade",
  name: "Wobble Spade",
  breakQuirk: "the blade chips into three crumbs",
};

describe("digToolFor", () => {
  it("gives a tool its name and break quirk", () => {
    expect(digToolFor("duck-scoop")).toEqual({
      id: "duck-scoop",
      name: "Duck Scoop",
      breakQuirk: "the duck lets out one last squeak",
    });
  });

  it.each([undefined, null, "", "blobby", "no-such-tool"])(
    "gives the Wobble Spade for %j",
    (id) => {
      expect(digToolFor(id)).toEqual(WOBBLE_SPADE);
    },
  );

  it("has a break quirk for every tool in the seed catalogue", () => {
    const tools = CATALOGUE_SEED.filter((item) => item.kind === "tool");
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(BREAK_QUIRKS[tool.id], tool.id).toBeTruthy();
    }
  });
});
