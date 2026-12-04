import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({
  env: { EDGE_CONFIG: "x", FEATURE_FLAGS_OVERRIDE: undefined, NODE_ENV: "production" },
}));
vi.mock("./edge-config", () => ({
  createEdgeFlagCache: () => ({ read: async () => ({ cosmetics_shop: true }) }),
}));
vi.mock("./console-flags", () => ({ consoleFlags: { read: async () => ({}) } }));

import { isShopOpen } from "./index";

describe("isShopOpen", () => {
  it("is open when the flag is on in Edge Config only", async () => {
    expect(await isShopOpen()).toBe(true);
  });
});
