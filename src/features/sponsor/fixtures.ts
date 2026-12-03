import type {
  SponsorCheckoutInput,
  SponsorTierId,
  SponsorTiersOutput,
  SponsorTierView,
} from "@repo/shared/contract";
import { CATALOGUE_SEED, SPONSOR_TIERS } from "~/features/cosmetics";

const SCENARIOS = ["ok", "guest", "owned", "closed", "error"] as const;
export type SponsorScenario = (typeof SCENARIOS)[number];

export function parseSponsorScenario(value: unknown): SponsorScenario {
  return SCENARIOS.find((scenario) => scenario === value) ?? "ok";
}

const PRICE_MINOR: Record<SponsorTierId, number> = {
  "usd-2": 200,
  "usd-4": 400,
  "usd-10": 1000,
};

/** Formats an integer minor-unit price (`500`, `"USD"`) as `"USD 2"`. */
export function formatMinorPrice(priceMinor: number, currency: string): string {
  const major = priceMinor / 100;
  const formatted = Number.isInteger(major) ? String(major) : major.toFixed(2);
  return `${currency} ${formatted}`;
}

/** The three sponsor tiers from the catalogue seed and tier definitions. */
export const FIXTURE_SPONSOR_TIERS: SponsorTierView[] = SPONSOR_TIERS.map((entry) => {
  const items = entry.cosmeticIds.map((id) => {
    const cosmetic = CATALOGUE_SEED.find((item) => item.id === id);
    if (!cosmetic) throw new Error(`Missing sponsor cosmetic: ${id}`);
    return { cosmetic, owned: false };
  });
  return {
    tier: entry.tier,
    priceMinor: PRICE_MINOR[entry.tier],
    currency: "USD",
    items,
    bonusPoints: entry.bonusPoints,
  };
});

export interface SponsorPort {
  tiers(): Promise<SponsorTiersOutput>;
  checkout(input: SponsorCheckoutInput): Promise<{ url: string }>;
  isLinked(): Promise<boolean>;
  /** The webhook-confirmed state of the order behind a Checkout session. */
  checkoutStatus(input: { sessionId: string }): Promise<{ status: "pending" | "paid" | "failed" }>;
}

/** Fixture adapter for local development, Storybook and Playwright without a payment gateway. */
export function createFixtureSponsorPort(scenario: SponsorScenario = "ok"): SponsorPort {
  return {
    async tiers(): Promise<SponsorTiersOutput> {
      if (scenario === "error") throw new Error("Fixture sponsor error");
      if (scenario === "closed") return { tiers: [], open: false };
      return {
        tiers: FIXTURE_SPONSOR_TIERS.map((entry) => ({
          ...entry,
          items: entry.items.map((item) => ({
            ...item,
            owned: scenario === "owned" && entry.tier === "usd-2",
          })),
        })),
        open: true,
      };
    },
    async checkout(input: SponsorCheckoutInput): Promise<{ url: string }> {
      if (scenario === "error") throw new Error("Checkout unavailable");
      if (input.ageConfirmed !== true) {
        throw new Error("Age confirmation is required");
      }
      return {
        url: `/sponsor?checkout=done&session_id=fixture-${encodeURIComponent(input.tier)}&item=${encodeURIComponent(input.cosmeticId)}`,
      };
    },
    async isLinked(): Promise<boolean> {
      return scenario !== "guest";
    },
    async checkoutStatus() {
      return { status: scenario === "error" ? ("failed" as const) : ("paid" as const) };
    },
  };
}
