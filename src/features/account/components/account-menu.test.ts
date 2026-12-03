import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {} }));
vi.mock("~/features/auth", () => ({}));
vi.mock("~/features/shop", () => ({}));
vi.mock("~/trpc/react", () => ({ useTRPCClient: () => ({}) }));

import { liveMerge } from "./account-menu";

describe("liveMerge", () => {
  it("calls account.mergeGuest once with the kept guest token", async () => {
    const mutate = vi.fn(async () => ({ merged: true, points: 120, items: 1 }));
    const merge = liveMerge(mutate);
    expect(await merge("guest-token")).toEqual({ merged: true, points: 120, items: 1 });
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({ guestToken: "guest-token" });
  });

  it("lets a failed merge reject, so the caller shows the stayed-behind toast", async () => {
    const merge = liveMerge(async () => {
      throw new Error("guest_token_invalid");
    });
    await expect(merge("guest-token")).rejects.toThrow("guest_token_invalid");
  });
});
