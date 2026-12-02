import { env } from "~/shared/config/env";
import { createAdyenProvider } from "../providers/adyen";
import { stripeProvider } from "../providers/stripe";
import type { EntitlementHook, OrderPaymentProvider } from "./types";

type RegistryEnv = Pick<
  typeof env,
  | "STRIPE_WEBHOOK_SECRET"
  | "ADYEN_API_KEY"
  | "ADYEN_MERCHANT_ACCOUNT"
  | "ADYEN_HMAC_KEY"
  | "ADYEN_ENVIRONMENT"
  | "ADYEN_LIVE_URL_PREFIX"
>;

/** Every provider whose secrets are set, by name. Stripe needs its webhook secret; Adyen its three keys. */
export function providersFromEnv(source: RegistryEnv): Map<string, OrderPaymentProvider> {
  const providers = new Map<string, OrderPaymentProvider>();
  if (source.STRIPE_WEBHOOK_SECRET) providers.set(stripeProvider.name, stripeProvider);
  if (source.ADYEN_API_KEY && source.ADYEN_MERCHANT_ACCOUNT && source.ADYEN_HMAC_KEY) {
    const adyen = createAdyenProvider({
      apiKey: source.ADYEN_API_KEY,
      merchantAccount: source.ADYEN_MERCHANT_ACCOUNT,
      hmacKey: source.ADYEN_HMAC_KEY,
      environment: source.ADYEN_ENVIRONMENT,
      liveUrlPrefix: source.ADYEN_LIVE_URL_PREFIX,
      fetch,
    });
    providers.set(adyen.name, adyen);
  }
  return providers;
}

/** The named provider, or the active one when no name is given. Null when it is not configured. */
export function resolveProvider(
  providers: Map<string, OrderPaymentProvider>,
  active: string,
  name?: string,
): OrderPaymentProvider | null {
  return providers.get(name ?? active) ?? null;
}

/** Every provider name the app knows, so a webhook route can tell an unknown name (404) from an unset one (503). */
export const KNOWN_PROVIDER_NAMES = ["stripe", "adyen"] as const;

const providers = providersFromEnv(env);
let hook: EntitlementHook | null = null;

/** Called by the sponsor-and-cosmetics spec to grant and revoke what an order bought. */
export function registerEntitlementHook(next: EntitlementHook | null): void {
  hook = next;
}

/** New checkouts use the active provider. Webhooks and reconciliation pass the provider the order names. */
export const getOrderProvider = (name?: string): OrderPaymentProvider | null =>
  resolveProvider(providers, env.PAYMENT_PROVIDER, name);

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
