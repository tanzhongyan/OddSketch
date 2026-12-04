import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {}, isEnvTrue: () => false }));
vi.mock("~/trpc/react", () => ({ useTRPCClient: () => ({}) }));

import { createFixturePorts } from "./fixtures";
import { PortsProvider, scopedKey, usePortsScope } from "./ports-provider";
import { PROFILE_KEY } from "./use-shop";

function Scope() {
  return <>{usePortsScope()}</>;
}

describe("ports cache scope", () => {
  it("keeps the live profile on the plain profile key", () => {
    expect(scopedKey(PROFILE_KEY, "live")).toEqual(PROFILE_KEY);
  });

  it("never lets fixture data share a cache key with live data", () => {
    const fixture = scopedKey(PROFILE_KEY, "fixture:ok");
    expect(fixture).not.toEqual(PROFILE_KEY);
    expect(fixture.slice(0, PROFILE_KEY.length)).not.toEqual([...PROFILE_KEY]);
  });

  it("scopes the tRPC ports live and every fake port as a fixture", () => {
    const scope = (node: React.ReactNode) => renderToStaticMarkup(node);
    expect(scope(<PortsProvider>{<Scope />}</PortsProvider>)).toBe("live");
    expect(scope(<PortsProvider scenario="guest">{<Scope />}</PortsProvider>)).toBe(
      "fixture:guest",
    );
    expect(scope(<PortsProvider ports={createFixturePorts()}>{<Scope />}</PortsProvider>)).toMatch(
      /^fixture:/,
    );
  });
});
