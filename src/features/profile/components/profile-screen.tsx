"use client";

import { PortsProvider, type Scenario } from "~/features/shop";
import { ProfileClient } from "./profile-client";

/** The connected /profile screen: ports first, then the page. */
export function ProfileScreen({ scenario }: { scenario?: Scenario }) {
  return (
    <PortsProvider scenario={scenario}>
      <ProfileClient />
    </PortsProvider>
  );
}
