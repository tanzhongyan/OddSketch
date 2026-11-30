"use client";

import { createContext, useContext, useState } from "react";
import { createFixturePorts, type Scenario } from "./fixtures";
import type { Ports, ProfilePort, ShopPort } from "./ports";

const PortsContext = createContext<Ports | null>(null);

/**
 * Supplies the shop and profile ports to the tree. Without `ports` it builds fixture adapters once
 * per mount, so nothing lives at module level. The tRPC adapters replace the fixtures here.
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
  const [own] = useState(() => ports ?? createFixturePorts({ scenario }));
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
