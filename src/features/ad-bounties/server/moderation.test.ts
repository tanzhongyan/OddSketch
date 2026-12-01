import { fixtureDrawing } from "@repo/shared/contract/fixtures/routes";
import { describe, expect, it, vi } from "vitest";
import { moderateAd, moderateImage, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const answer = (flagged: boolean) =>
  vi.fn<typeof fetch>(async () => Response.json({ results: [{ flagged }] }));
const bodyOf = (fetchMock: ReturnType<typeof answer>) =>
  JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
    model: string;
    input: { type: string; image_url: { url: string } }[];
  };
const slow = vi.fn<typeof fetch>(
  (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }),
);

describe("moderateAd", () => {
  it("renders the strokes to one PNG and approves a clean drawing", async () => {
    const fetchMock = answer(false);
    await expect(
      moderateAd({ strokes: fixtureDrawing }, { fetch: fetchMock, apiKey: "k" }),
    ).resolves.toBe("approved");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.openai.com/v1/moderations");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer k");
    const body = bodyOf(fetchMock);
    expect(body.model).toBe("omni-moderation-latest");
    expect(body.input).toHaveLength(1);
    const dataUrl = body.input[0]?.image_url.url ?? "";
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    const png = Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
    expect([...png.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect(png.readUInt32BE(16)).toBe(320);
    expect(png.readUInt32BE(20)).toBe(240);
  });

  it("rejects a flagged drawing", async () => {
    await expect(
      moderateAd({ strokes: fixtureDrawing }, { fetch: answer(true), apiKey: "k" }),
    ).resolves.toBe("rejected");
  });

  it("leaves a drawing pending when the call fails, times out or has no key", async () => {
    const failing = vi.fn<typeof fetch>(async () => new Response("down", { status: 503 }));
    await expect(
      moderateAd({ strokes: fixtureDrawing }, { fetch: failing, apiKey: "k" }),
    ).resolves.toBe("pending");
    await expect(
      moderateAd({ strokes: fixtureDrawing }, { fetch: slow, apiKey: "k", timeoutMs: 20 }),
    ).resolves.toBe("pending");
    const unused = answer(false);
    await expect(
      moderateAd({ strokes: fixtureDrawing }, { fetch: unused, apiKey: undefined }),
    ).resolves.toBe("pending");
    expect(unused).not.toHaveBeenCalled();
  });
});

describe("moderateImage", () => {
  const image = { bytes: new Uint8Array([1, 2, 3]), contentType: "image/webp" };

  it("sends the picture bytes as one data URL", async () => {
    const fetchMock = answer(false);
    await expect(moderateImage(image, { fetch: fetchMock, apiKey: "k" })).resolves.toBe("clean");
    const body = bodyOf(fetchMock);
    expect(body.input).toEqual([
      { type: "image_url", image_url: { url: "data:image/webp;base64,AQID" } },
    ]);
  });

  it("answers flagged for a flagged picture", async () => {
    await expect(moderateImage(image, { fetch: answer(true), apiKey: "k" })).resolves.toBe(
      "flagged",
    );
  });

  it("throws when the call fails, times out or has no key", async () => {
    const failing = vi.fn<typeof fetch>(async () => {
      throw new Error("network");
    });
    await expect(moderateImage(image, { fetch: failing, apiKey: "k" })).rejects.toThrow();
    await expect(
      moderateImage(image, { fetch: slow, apiKey: "k", timeoutMs: 20 }),
    ).rejects.toThrow();
    await expect(
      moderateImage(image, { fetch: answer(false), apiKey: undefined }),
    ).rejects.toThrow();
    const malformed = vi.fn<typeof fetch>(async () => Response.json({ results: [] }));
    await expect(moderateImage(image, { fetch: malformed, apiKey: "k" })).rejects.toThrow();
  });
});

it("hides a drawing at 3 reports", () => {
  expect(REPORT_AUTO_HIDE_THRESHOLD).toBe(3);
});
