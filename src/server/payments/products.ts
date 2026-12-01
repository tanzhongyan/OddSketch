/** The server-side Product catalogue. Clients send a product key only, never an amount. */
export const PRODUCTS = {
  sponsor_sgd_5: { amountMinor: 500, currency: "SGD", name: "OddSketch sponsor: SGD 5" },
  sponsor_sgd_15: { amountMinor: 1500, currency: "SGD", name: "OddSketch sponsor: SGD 15" },
  sponsor_sgd_50: { amountMinor: 5000, currency: "SGD", name: "OddSketch sponsor: SGD 50" },
} as const satisfies Record<string, { amountMinor: number; currency: string; name: string }>;

export type ProductKey = keyof typeof PRODUCTS;
