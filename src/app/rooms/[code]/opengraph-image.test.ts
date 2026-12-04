import { afterEach, describe, expect, it, vi } from "vitest";
import { ogImageFor, roomInviteImage } from "~/shared/seo/og-template";
import Image, { alt } from "./opengraph-image";

const bytes = async (response: Response | Promise<Response>) =>
  Buffer.from(await (await response).arrayBuffer());
const render = (code: string) => bytes(Image({ params: Promise.resolve({ code }) }));

describe("room invite share card", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the room code from the link, upper-cased, without any network call", async () => {
    const realFetch = globalThis.fetch;
    const network: string[] = [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("data:")) return realFetch(input, init);
      network.push(url);
      return Promise.reject(new Error("no network"));
    });
    expect((await render("ghst")).equals(await bytes(roomInviteImage("GHST")))).toBe(true);
    expect(network).toEqual([]);
  }, 30_000);

  it.each(["GHOST", "GH1T", "%3Cscript%3E"])(
    "falls back to the Ghost Rooms card for the bad code %s",
    async (code) => {
      expect((await render(code)).equals(await bytes(ogImageFor("/rooms")))).toBe(true);
    },
    30_000,
  );

  it("describes the invite in its alt text", () => {
    expect(alt).toContain("Join my Ghost Room");
  });
});
