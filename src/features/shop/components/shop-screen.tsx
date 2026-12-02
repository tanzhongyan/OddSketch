"use client";

import { Suspense } from "react";
import type { Scenario } from "../fixtures";
import { PortsProvider } from "../ports-provider";
import { ShopClient, ShopSkeleton } from "./shop-client";

/** The connected /shop screen: ports first, then the page. */
export function ShopScreen({
  scenario,
  resumeRedeemId,
}: {
  scenario?: Scenario;
  resumeRedeemId?: string | null;
}) {
  return (
    <PortsProvider scenario={scenario}>
      <Suspense fallback={<ShopSkeleton />}>
        <ShopClient resumeRedeemId={resumeRedeemId} />
      </Suspense>
    </PortsProvider>
  );
}
