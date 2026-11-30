import { describe, expect, it } from "vitest";
import { makePlayer } from "../testing/room-fixtures";
import { startBlockerText } from "./lobby-rules";

describe("startBlockerText", () => {
  const host = makePlayer({ id: "h", ready: false });
  it("needs two players", () => {
    expect(startBlockerText([host], "h")).toMatch(/at least 2/);
  });
  it("counts players who are not ready, ignoring the host and absent players", () => {
    const a = makePlayer({ id: "a" });
    const b = makePlayer({ id: "b" });
    const gone = makePlayer({ id: "c", connected: false });
    expect(startBlockerText([host, a, b, gone], "h")).toBe("Waiting for 2 players to get ready.");
    expect(startBlockerText([host, a, { ...b, ready: true }], "h")).toBe(
      "Waiting for 1 player to get ready.",
    );
  });
  it("is clear when everyone is ready", () => {
    expect(startBlockerText([host, makePlayer({ id: "a", ready: true })], "h")).toBeNull();
  });
});
