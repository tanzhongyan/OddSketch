import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnnouncer } from "./announcer";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const heard: string[] = [];
  const announcer = createAnnouncer({
    intervalMs: 4000,
    now: () => Date.now(),
    announce: (text) => heard.push(text),
  });
  return { heard, announcer };
}

describe("createAnnouncer", () => {
  it("announces the first text at once", () => {
    const { heard, announcer } = setup();
    announcer.push("pizza");
    expect(heard).toEqual(["pizza"]);
  });

  it("holds later changes until the interval passes, then says only the latest", () => {
    const { heard, announcer } = setup();
    announcer.push("pizza");
    vi.advanceTimersByTime(500);
    announcer.push("bread");
    vi.advanceTimersByTime(500);
    announcer.push("hot dog");
    expect(heard).toEqual(["pizza"]);
    vi.advanceTimersByTime(2999);
    expect(heard).toEqual(["pizza"]);
    vi.advanceTimersByTime(1);
    expect(heard).toEqual(["pizza", "hot dog"]);
  });

  it("stays quiet when the text returns to what was last read", () => {
    const { heard, announcer } = setup();
    announcer.push("pizza");
    vi.advanceTimersByTime(500);
    announcer.push("bread");
    announcer.push("pizza");
    vi.advanceTimersByTime(5000);
    expect(heard).toEqual(["pizza"]);
  });

  it("empties the region when the text goes away and announces the next one at once", () => {
    const { heard, announcer } = setup();
    announcer.push("pizza");
    announcer.push(null);
    announcer.push("bread");
    expect(heard).toEqual(["pizza", "", "bread"]);
  });

  it("drops a held announcement on dispose", () => {
    const { heard, announcer } = setup();
    announcer.push("pizza");
    announcer.push("bread");
    announcer.dispose();
    vi.advanceTimersByTime(5000);
    expect(heard).toEqual(["pizza"]);
  });
});
