import { CREDIT_LINE, PEEK_DOODLES_PER_CLASS } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { fetchPeek, type PeekFile, peekFileSchema, peekSlug, peekUrl } from "./peek-file";

function validFile(className = "cat"): PeekFile {
  return {
    class: className,
    credit: CREDIT_LINE,
    doodles: Array.from({ length: PEEK_DOODLES_PER_CLASS }, (_, i) => ({
      key: `589179661582336${i}`,
      strokes: [
        [
          [12, 40, 88],
          [20, 18, 30],
        ],
      ],
    })),
  };
}

describe("peekSlug and peekUrl", () => {
  it("lowercases and turns spaces and underscores into hyphens", () => {
    expect(peekSlug("cat")).toBe("cat");
    expect(peekSlug("flying saucer")).toBe("flying-saucer");
    expect(peekSlug("flying_saucer")).toBe("flying-saucer");
    expect(peekSlug("The_Eiffel_Tower")).toBe("the-eiffel-tower");
    expect(peekUrl("flying_saucer")).toBe("/peek/flying-saucer.json");
  });
});

describe("peekFileSchema", () => {
  it("accepts a valid 6-doodle peek file with or without credit", () => {
    const withCredit = validFile("cat");
    expect(peekFileSchema.safeParse(withCredit).success).toBe(true);

    const { credit: _credit, ...withoutCredit } = withCredit;
    expect(peekFileSchema.safeParse(withoutCredit).success).toBe(true);
  });

  it("rejects wrong doodle count, out-of-range coordinates, or mismatched x/y lengths", () => {
    const f = validFile("cat");
    expect(peekFileSchema.safeParse({ ...f, doodles: f.doodles.slice(0, 5) }).success).toBe(false);

    const badCoord = {
      ...f,
      doodles: f.doodles.map((d, idx) =>
        idx === 0
          ? {
              ...d,
              strokes: [
                [
                  [256, 40, 88],
                  [20, 18, 30],
                ],
              ],
            }
          : d,
      ),
    };
    expect(peekFileSchema.safeParse(badCoord).success).toBe(false);

    const mismatch = {
      ...f,
      doodles: f.doodles.map((d, idx) =>
        idx === 0
          ? {
              ...d,
              strokes: [
                [
                  [10, 20, 30],
                  [10, 20],
                ],
              ],
            }
          : d,
      ),
    };
    expect(peekFileSchema.safeParse(mismatch).success).toBe(false);
  });
});

describe("fetchPeek", () => {
  it("fetches peekUrl and returns parsed data", async () => {
    const sample = validFile("flying_saucer");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(sample), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const result = await fetchPeek("flying_saucer", fetcher);
    expect(fetcher).toHaveBeenCalledWith("/peek/flying-saucer.json");
    expect(result).toEqual(sample);
  });

  it("rejects on HTTP error or invalid JSON payload", async () => {
    const failHttp = vi.fn<typeof fetch>().mockResolvedValue(new Response("nope", { status: 404 }));
    await expect(fetchPeek("cat", failHttp)).rejects.toThrow(/404/);

    const badBody = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ class: "cat", doodles: [] }), { status: 200 }),
      );
    await expect(fetchPeek("cat", badBody)).rejects.toThrow(/Invalid peek file/);
  });
});
