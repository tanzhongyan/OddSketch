import { describe, expect, it, vi } from "vitest";
import { buildTrpcHeaders } from "./headers";

describe("buildTrpcHeaders", () => {
  it("adds a Bearer header when a token exists", async () => {
    const getToken = vi.fn().mockResolvedValue("sample-jwt-token");
    const headers = await buildTrpcHeaders(getToken);

    expect(headers.get("x-trpc-source")).toBe("nextjs-react");
    expect(headers.get("Authorization")).toBe("Bearer sample-jwt-token");
  });

  it("omits Authorization when there is no token", async () => {
    const getToken = vi.fn().mockResolvedValue(null);
    const headers = await buildTrpcHeaders(getToken);

    expect(headers.get("x-trpc-source")).toBe("nextjs-react");
    expect(headers.has("Authorization")).toBe(false);
  });

  it("reads the token on every call", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("token-one").mockResolvedValueOnce("token-two");

    const headers1 = await buildTrpcHeaders(getToken);
    const headers2 = await buildTrpcHeaders(getToken);

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(headers1.get("Authorization")).toBe("Bearer token-one");
    expect(headers2.get("Authorization")).toBe("Bearer token-two");
  });
});
