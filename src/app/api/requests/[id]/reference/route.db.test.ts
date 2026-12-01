import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { requestRows } from "~/features/ad-bounties/testing/db-fixtures";
import { GET } from "./route";

const rows = requestRows();
afterEach(() => rows.cleanup());

const picture = {
  contentType: "image/webp",
  bytes: new Uint8Array([1, 2, 3, 4]),
  altText: "A cup",
};
const get = (id: string) =>
  GET(new Request(`http://localhost/api/requests/${id}/reference`), {
    params: Promise.resolve({ id }),
  });

describe("GET /api/requests/[id]/reference", () => {
  it("serves the stored bytes with their type, nosniff and a day of caching", async () => {
    const campaign = await rows.campaign({}, { image: picture });
    const response = await get(campaign.id);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3, 4]);
  });

  it("answers 404 for a draft, an unknown id, a malformed id and a Request with no picture", async () => {
    const draft = await rows.campaign({ status: "draft" }, { image: picture });
    const bare = await rows.campaign();
    for (const id of [draft.id, randomUUID(), "not-a-uuid", bare.id]) {
      expect((await get(id)).status).toBe(404);
    }
  });
});
