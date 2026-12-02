"use client";

import { createContext, useContext, useState } from "react";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";
import { createFixturePorts, type Scenario } from "./fixtures";
import type { Ports, ProfilePort, ShopPort } from "./ports";
import { createTrpcPorts } from "./trpc-ports";

const PortsContext = createContext<Ports | null>(null);

/**
 * Supplies the shop and profile ports to the tree: `ports` when given, fixture adapters when a
 * `scenario` is asked for (dev and stories), else the tRPC adapters. Built once per mount, so
 * nothing lives at module level.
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
  const [own] = useState(
    () =>
      ports ??
      (scenario || FIXTURE_PORTS ? createFixturePorts({ scenario }) : createTrpcPorts(client)),
  );
  return <PortsContext.Provider value={own}>{children}</PortsContext.Provider>;
}

function usePorts(): Ports {
  const ports = useContext(PortsContext);
  if (!ports) throw new Error("PortsProvider is missing");
  return ports;
}

export function useShopPort(): ShopPort {
  return usePorts().shop;
}

export function useProfilePort(): ProfilePort {
  return usePorts().profile;
}
