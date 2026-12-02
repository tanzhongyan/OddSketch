import type { EntitlementHook, OrderPaymentProvider } from "./types";

let provider: OrderPaymentProvider | null = null;
let hook: EntitlementHook | null = null;

/** Called once at startup by whoever reads the provider secrets (Infra wires `ADYEN_*` in env.js). */
export function registerOrderProvider(next: OrderPaymentProvider | null): void {
  provider = next;
}

/** Called by the sponsor-and-cosmetics spec to grant and revoke what an order bought. */
export function registerEntitlementHook(next: EntitlementHook | null): void {
  hook = next;
}

export const getOrderProvider = (): OrderPaymentProvider | null => provider;

/** Until a hook is registered every call throws, so a reconcile run changes no order. */
export const entitlementHook: EntitlementHook = {
  grant: (order) => delegate("grant", order),
  revoke: (order) => delegate("revoke", order),
  suspend: (order) => delegate("suspend", order),
  restore: (order) => delegate("restore", order),
};

function delegate(method: keyof EntitlementHook, order: Parameters<EntitlementHook["grant"]>[0]) {
  if (!hook) throw new Error("No entitlement hook registered");
  return hook[method](order);
}
