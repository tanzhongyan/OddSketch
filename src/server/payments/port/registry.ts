import { env } from "~/shared/config/env";
import { createAdyenProvider } from "./adyen";
import type { EntitlementHook, OrderPaymentProvider } from "./types";

type AdyenEnv = Pick<
  typeof env,
  | "PAYMENT_PROVIDER"
  | "ADYEN_API_KEY"
  | "ADYEN_MERCHANT_ACCOUNT"
  | "ADYEN_HMAC_KEY"
  | "ADYEN_ENVIRONMENT"
  | "ADYEN_LIVE_URL_PREFIX"
>;

/** The Adyen provider, only when PAYMENT_PROVIDER=adyen and the three keys are set. */
export function orderProviderFromEnv(source: AdyenEnv): OrderPaymentProvider | null {
  if (source.PAYMENT_PROVIDER !== "adyen") return null;
  if (!source.ADYEN_API_KEY || !source.ADYEN_MERCHANT_ACCOUNT || !source.ADYEN_HMAC_KEY)
    return null;
  return createAdyenProvider({
    apiKey: source.ADYEN_API_KEY,
    merchantAccount: source.ADYEN_MERCHANT_ACCOUNT,
    hmacKey: source.ADYEN_HMAC_KEY,
    environment: source.ADYEN_ENVIRONMENT,
    liveUrlPrefix: source.ADYEN_LIVE_URL_PREFIX,
    fetch,
  });
}

let provider: OrderPaymentProvider | null = orderProviderFromEnv(env);
let hook: EntitlementHook | null = null;

/** Replaces the provider built from `ADYEN_*` at load; tests and a custom adapter use it. */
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
  grant: (order, tx) => delegate("grant", order, tx),
  revoke: (order, tx) => delegate("revoke", order, tx),
  suspend: (order, tx) => delegate("suspend", order, tx),
  restore: (order, tx) => delegate("restore", order, tx),
};

function delegate(
  method: keyof EntitlementHook,
  order: Parameters<EntitlementHook["grant"]>[0],
  tx: Parameters<EntitlementHook["grant"]>[1],
) {
  if (!hook) throw new Error("No entitlement hook registered");
  return hook[method](order, tx);
}
