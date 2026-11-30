"use client";

import type { Scenario } from "../fixtures";
import { PortsProvider } from "../ports-provider";
import { ShopClient } from "./shop-client";

/** The connected /shop screen: ports first, then the page. */
export function ShopScreen({
  scenario,
  resumeBuyId,
}: {
  scenario?: Scenario;
  resumeBuyId?: string | null;
}) {
  return (
    <PortsProvider scenario={scenario}>
      <ShopClient resumeBuyId={resumeBuyId} />
    </PortsProvider>
  );
}
