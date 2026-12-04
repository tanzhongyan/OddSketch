"use client";

import { createContext, useContext, useState } from "react";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";
import { createFixturePorts, type Scenario } from "./fixtures";
import type { Ports, ProfilePort, ShopPort } from "./ports";
import { createTrpcPorts } from "./trpc-ports";

/** `live` reads the tRPC routes; anything else is fake data under its own cache keys. */
export type PortsScope = "live" | `fixture:${string}`;

interface PortsValue {
  ports: Ports;
  scope: PortsScope;
}

const PortsContext = createContext<PortsValue | null>(null);

/** The query key for a scope: live keys stay as they are, fake data never shares them. */
export function scopedKey<K extends readonly unknown[]>(key: K, scope: PortsScope) {
  return scope === "live" ? key : ([scope, ...key] as const);
}

/**
 * Supplies the shop and profile ports to the tree: `ports` when given (stories and tests), fixture
 * adapters when a `scenario` is asked for, else the tRPC adapters. Built once per mount, so nothing
 * lives at module level. Fake ports read and write their own cache keys.
 */
export function PortsProvider({
  ports,
  scenario,
  children,
}: {
  ports?: Ports;
  scenario?: Scenario;
  children: React.ReactNode;
}) {
  const client = useTRPCClient();
  const [own] = useState<PortsValue>(() => {
    if (ports) return { ports, scope: "fixture:given" };
    if (scenario || FIXTURE_PORTS) {
      return { ports: createFixturePorts({ scenario }), scope: `fixture:${scenario ?? "ok"}` };
    }
    return { ports: createTrpcPorts(client), scope: "live" };
  });
  return <PortsContext.Provider value={own}>{children}</PortsContext.Provider>;
}

function usePorts(): PortsValue {
  const value = useContext(PortsContext);
  if (!value) throw new Error("PortsProvider is missing");
  return value;
}

export function useShopPort(): ShopPort {
  return usePorts().ports.shop;
}

export function useProfilePort(): ProfilePort {
  return usePorts().ports.profile;
}

/** The cache scope of the nearest ports. */
export function usePortsScope(): PortsScope {
  return usePorts().scope;
}
