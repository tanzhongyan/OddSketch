import { describe, expect, it, vi } from "vitest";
import { dockStore } from "./use-floating-dock";

describe("dockStore", () => {
  it("rests shown with no raise", () => {
    expect(dockStore.snapshot()).toEqual({ hidden: false, raise: 0 });
  });

  it("hides while any caller holds a hide", () => {
    const first = dockStore.hide();
    const second = dockStore.hide();
    first();
    expect(dockStore.snapshot().hidden).toBe(true);
    second();
    expect(dockStore.snapshot().hidden).toBe(false);
  });

  it("takes the largest raise and drops it on release", () => {
    const low = dockStore.raise(40);
    const high = dockStore.raise(90);
    expect(dockStore.snapshot().raise).toBe(90);
    high();
    expect(dockStore.snapshot().raise).toBe(40);
    low();
    expect(dockStore.snapshot().raise).toBe(0);
  });

  it("keeps the same snapshot when nothing changed and tells subscribers", () => {
    const listener = vi.fn();
    const stop = dockStore.subscribe(listener);
    const before = dockStore.snapshot();
    const release = dockStore.raise(0);
    expect(dockStore.snapshot()).toBe(before);
    release();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });
});
