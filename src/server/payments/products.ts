/** The server-side Product catalogue. Clients send a product key only, never an amount. */
export const PRODUCTS = {
  sponsor_usd_2: { amountMinor: 200, currency: "USD", name: "OddSketch sponsor: USD 2" },
  sponsor_usd_4: { amountMinor: 400, currency: "USD", name: "OddSketch sponsor: USD 4" },
  sponsor_usd_10: { amountMinor: 1000, currency: "USD", name: "OddSketch sponsor: USD 10" },
} as const satisfies Record<string, { amountMinor: number; currency: string; name: string }>;

export type ProductKey = keyof typeof PRODUCTS;
