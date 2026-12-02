import { describe, expect, it } from "vitest";
import { fixturePortsOn } from "./fixture-ports";

describe("fixturePortsOn", () => {
  it("is on only outside production and only when asked for", () => {
    expect(fixturePortsOn({ NODE_ENV: "development", NEXT_PUBLIC_FIXTURE_PORTS: true })).toBe(true);
    expect(fixturePortsOn({ NODE_ENV: "test", NEXT_PUBLIC_FIXTURE_PORTS: true })).toBe(true);
    expect(fixturePortsOn({ NODE_ENV: "development" })).toBe(false);
    expect(fixturePortsOn({ NODE_ENV: "development", NEXT_PUBLIC_FIXTURE_PORTS: false })).toBe(
      false,
    );
  });

  it("never serves fixtures in production, whatever the variable says", () => {
    expect(fixturePortsOn({ NODE_ENV: "production", NEXT_PUBLIC_FIXTURE_PORTS: true })).toBe(false);
  });
});
