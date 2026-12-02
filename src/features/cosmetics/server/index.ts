export { CATALOGUE_SEED } from "../catalogue";
export { seedCatalogue } from "./catalogue-seed";

import { registerEntitlementHook } from "~/server/payments/port/registry";
import { sponsorEntitlementHook } from "./entitlement";

export { applySponsorEvent, sponsorPaymentHook } from "./entitlement";
export { equippedOf } from "./service";

// Registering on import means any route that loads this barrel gets a working port hook.
registerEntitlementHook(sponsorEntitlementHook);
