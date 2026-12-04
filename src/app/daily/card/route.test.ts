import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { dailyResultImage, ogImageFor } from "~/shared/seo/og-template";
import { GET } from "./route";

const bytes = async (response: Response | Promise<Response>) =>
  Buffer.from(await (await response).arrayBuffer());
const card = (query: string) =>
  bytes(GET(new NextRequest(`https://oddsketch.io/daily/card${query}`)));

describe("Daily result share card", () => {
  it("shows the shared depth and its layer", async () => {
    const expected = await bytes(
      dailyResultImage({ metres: 187, layerName: "Clay Cellar", layerIndex: 4 }),
    );
    expect((await card("?depth=187")).equals(expected)).toBe(true);
  }, 30_000);

  it("clamps a depth past the deepest possible run", async () => {
    const expected = await bytes(
      dailyResultImage({ metres: 490, layerName: "Candy Core", layerIndex: 8 }),
    );
    expect((await card("?depth=9999")).equals(expected)).toBe(true);
  }, 30_000);

  it.each(["", "?depth=", "?depth=abc", "?depth=-5", "?depth=1.5", "?depth=12&depth=40"])(
    "falls back to the Daily card for %j",
    async (query) => {
      expect((await card(query)).equals(await bytes(ogImageFor("/daily")))).toBe(true);
    },
    30_000,
  );
});
