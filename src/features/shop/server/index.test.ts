import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({
  env: { EDGE_CONFIG: "x", FEATURE_FLAGS_OVERRIDE: undefined, NODE_ENV: "production" },
}));
vi.mock("./edge-config", () => ({
  createEdgeFlagCache: () => ({ read: () => ({ cosmetics_shop: true }) }),
}));

import { isShopOpen } from "./index";

describe("isShopOpen", () => {
  it("is open when the flag is on in Edge Config only", () => {
    expect(isShopOpen()).toBe(true);
  });
});
