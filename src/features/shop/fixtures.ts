import {
  type AppErrorCode,
  checkDisplayName,
  POWER_UP_DEFS,
  POWER_UP_IDS,
  POWER_UP_SEED_PRICES,
  POWERUP_DAILY_USES_MAX,
  POWERUP_HELD_MAX,
  type PowerUpId,
} from "@repo/shared/contract";
import { CATALOGUE_SEED, STARTER_SET, saleState } from "~/features/cosmetics";
import {
  type BuyInput,
  type Cosmetic,
  type CosmeticsListOutput,
  type DailyHistory,
  type Equipped,
  type InventoryItem,
  PortError,
  type Ports,
  type PowerUpBuyInput,
  type PowerUpsListOutput,
  type Profile,
} from "./ports";

const SCENARIOS = [
  "ok",
  "guest",
  "insufficient_points",
  "sold_out",
  "not_for_sale",
  "already_owned",
  "held_limit",
  "link_required",
  "slow",
  "empty",
  "error",
] as const;
export type Scenario = (typeof SCENARIOS)[number];

export function parseScenario(value: unknown): Scenario {
  return SCENARIOS.find((scenario) => scenario === value) ?? "ok";
}

export interface FixtureStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function memoryStore(): FixtureStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

/** The browser store when there is one, else memory. Read at call time so server render is safe. */
function browserStore(): FixtureStore {
  try {
    if (typeof window !== "undefined") return window.localStorage;
  } catch {
    // Storage can be blocked; fall through to memory.
  }
  return memoryStore();
}

const STORE_KEY = "oddsketch.fixture.shop";
const STARTER_BALANCE = 520;

/** Edge states on top of the seed: one limited item sold out, one whose sale has ended. */
const EDGE_STATES: Record<string, Partial<Cosmetic>> = {
  "moon-rock-pick": { stock: 0 },
  "candy-corn-pick": { endsAt: "2026-10-31" },
};

/** The seed catalogue of sponsor-and-cosmetics, with the edge states above. */
export const FIXTURE_CATALOGUE: Cosmetic[] = CATALOGUE_SEED.map((item) => ({
  ...item,
  ...EDGE_STATES[item.id],
}));

interface World {
  balance: number;
  inventory: InventoryItem[];
  held: Partial<Record<PowerUpId, number>>;
  history: DailyHistory;
  /** Set by a rename; the fixture handle until then. */
  handle?: string;
}

const owned = (
  cosmeticId: string,
  source: InventoryItem["source"],
  extra: Partial<InventoryItem> = {},
): InventoryItem => ({
  cosmeticId,
  source,
  equipped: false,
  revoked: false,
  suspended: false,
  ...extra,
});

const HISTORY: DailyHistory = [
  { date: "2026-11-20", totalMetres: 245, layer: "clay-cellar", roundsPlayed: 7, assisted: false },
  { date: "2026-11-19", totalMetres: 96, layer: "wormy-soil", roundsPlayed: 5, assisted: false },
  { date: "2026-11-18", totalMetres: 180, layer: "clay-cellar", roundsPlayed: 7, assisted: true },
  { date: "2026-11-17", totalMetres: 281, layer: "gem-pocket", roundsPlayed: 7, assisted: false },
  { date: "2026-11-16", totalMetres: 42, layer: "sunny-lawn", roundsPlayed: 3, assisted: false },
  { date: "2026-11-15", totalMetres: 140, layer: "junk-drawer", roundsPlayed: 6, assisted: false },
  { date: "2026-11-14", totalMetres: 212, layer: "bone-attic", roundsPlayed: 7, assisted: false },
];

function initialWorld(scenario: Scenario): World {
  const inventory = Object.values(STARTER_SET).map((id) =>
    owned(id, "starter", { equipped: true }),
  );
  if (scenario === "ok" || scenario === "slow" || scenario === "already_owned") {
    inventory.push(
      owned("toast-ghost", "shop"),
      owned("hourglass-pencil", "shop"),
      owned("sticker-sheet", "shop", { revoked: true }),
      owned("gold-sticker-pack", "sponsor", { suspended: true }),
    );
  }
  return {
    balance: scenario === "insufficient_points" ? 40 : STARTER_BALANCE,
    inventory,
    held: scenario === "held_limit" ? { peek: POWERUP_HELD_MAX - 1 } : {},
    history: HISTORY,
  };
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Scenarios that make every redeem fail with one code, whatever the item. */
const SCENARIO_REDEEM_ERROR: Partial<Record<Scenario, AppErrorCode>> = {
  insufficient_points: "insufficient_points",
  sold_out: "sold_out",
  not_for_sale: "not_for_sale",
  already_owned: "already_owned",
  held_limit: "held_limit",
  link_required: "link_required",
  guest: "link_required",
};

/** The codes only one route can answer. */
const ONLY_FOR: Partial<Record<AppErrorCode, "cosmetic" | "power-up">> = {
  sold_out: "cosmetic",
  not_for_sale: "cosmetic",
  already_owned: "cosmetic",
  held_limit: "power-up",
};

export interface FixtureOptions {
  scenario?: Scenario;
  store?: () => FixtureStore;
  /** Milliseconds each call waits. `slow` multiplies it. */
  latencyMs?: number;
}

const kindOf = (cosmeticId: string) => FIXTURE_CATALOGUE.find((c) => c.id === cosmeticId)?.kind;

function equippedMap(world: World): Equipped {
  const byKind: Equipped = { ...STARTER_SET };
  for (const entry of world.inventory) {
    const kind = kindOf(entry.cosmeticId);
    if (kind && entry.equipped && !entry.revoked && !entry.suspended) {
      byKind[kind] = entry.cosmeticId;
    }
  }
  return byKind;
}

/** Owned, unrevoked, unsuspended cosmetics that grant each power-up: one free use a day each. */
function freeGrants(world: World): Partial<Record<PowerUpId, number>> {
  const grants: Partial<Record<PowerUpId, number>> = {};
  for (const entry of world.inventory) {
    if (entry.revoked || entry.suspended) continue;
    const grant = FIXTURE_CATALOGUE.find((c) => c.id === entry.cosmeticId)?.grantsPowerUp;
    if (grant) grants[grant] = (grants[grant] ?? 0) + 1;
  }
  return grants;
}

const utcToday = () => new Date().toISOString().slice(0, 10);

/** Both ports over one in-memory world saved to the store, so redeems and equips survive a reload. */
export function createFixturePorts(options: FixtureOptions = {}): Ports {
  const scenario = options.scenario ?? "ok";
  const getStore = options.store ?? browserStore;
  const wait = delay.bind(null, (options.latencyMs ?? 120) * (scenario === "slow" ? 12 : 1));
  const key = `${STORE_KEY}.${scenario}`;
  const linked = scenario !== "guest";

  const read = (): World => {
    const raw = getStore().getItem(key);
    if (raw) {
      try {
        return JSON.parse(raw) as World;
      } catch {
        // A damaged save starts over.
      }
    }
    return initialWorld(scenario);
  };
  const write = (world: World) => getStore().setItem(key, JSON.stringify(world));
  const guard = async () => {
    await wait();
    if (scenario === "error") throw new PortError(null, "fixture error");
  };
  const scenarioError = (route: "cosmetic" | "power-up") => {
    const code = SCENARIO_REDEEM_ERROR[scenario];
    if (code && (ONLY_FOR[code] ?? route) === route) throw new PortError(code);
  };

  return {
    shop: {
      async list(): Promise<CosmeticsListOutput> {
        await guard();
        const world = read();
        const redeemed = new Set(
          world.inventory.filter((e) => e.source === "shop").map((e) => e.cosmeticId),
        );
        return {
          catalogue:
            scenario === "empty"
              ? []
              : FIXTURE_CATALOGUE.map((c) =>
                  c.stock !== null && redeemed.has(c.id) && c.stock > 0
                    ? { ...c, stock: c.stock - 1 }
                    : c,
                ),
          inventory: world.inventory,
          balance: world.balance,
        };
      },
      async balance() {
        await guard();
        return read().balance;
      },
      async buy({ cosmeticId }: BuyInput) {
        await guard();
        scenarioError("cosmetic");
        const world = read();
        const found = FIXTURE_CATALOGUE.find((c) => c.id === cosmeticId);
        const sale = found ? saleState(found, utcToday()) : "not_for_sale";
        if (!found || found.pricePoints === null || sale === "ended" || sale === "not_for_sale") {
          throw new PortError("not_for_sale");
        }
        if (sale === "sold_out") throw new PortError("sold_out");
        if (world.inventory.some((e) => e.cosmeticId === cosmeticId)) {
          throw new PortError("already_owned");
        }
        if (world.balance < found.pricePoints) throw new PortError("insufficient_points");
        const redeemed = owned(cosmeticId, "shop");
        world.balance -= found.pricePoints;
        world.inventory.push(redeemed);
        write(world);
        return { balance: world.balance, item: redeemed };
      },
      async equip(cosmeticId: string) {
        await guard();
        const world = read();
        const target = world.inventory.find(
          (e) => e.cosmeticId === cosmeticId && !e.revoked && !e.suspended,
        );
        const kind = kindOf(cosmeticId);
        if (!target || !kind) throw new PortError(null, "not owned");
        for (const entry of world.inventory) {
          if (kindOf(entry.cosmeticId) === kind) entry.equipped = entry.cosmeticId === cosmeticId;
        }
        write(world);
        return { equipped: equippedMap(world) };
      },
      async powerUps(): Promise<PowerUpsListOutput> {
        await guard();
        const world = read();
        const grants = freeGrants(world);
        return {
          powerUps:
            scenario === "empty"
              ? []
              : POWER_UP_IDS.map((id) => ({
                  id,
                  ...POWER_UP_DEFS[id],
                  modes: [...POWER_UP_DEFS[id].modes],
                  pricePoints: POWER_UP_SEED_PRICES[id],
                  held: world.held[id] ?? 0,
                  freeToday: grants[id] ?? 0,
                })),
          balance: world.balance,
          usesLeftToday: POWERUP_DAILY_USES_MAX,
        };
      },
      async buyPowerUp({ powerUpId }: PowerUpBuyInput) {
        await guard();
        scenarioError("power-up");
        const world = read();
        const held = world.held[powerUpId] ?? 0;
        if (held >= POWERUP_HELD_MAX) throw new PortError("held_limit");
        const price = POWER_UP_SEED_PRICES[powerUpId];
        if (world.balance < price) throw new PortError("insufficient_points");
        world.balance -= price;
        world.held[powerUpId] = held + 1;
        write(world);
        return { balance: world.balance, held: held + 1 };
      },
    },
    profile: {
      async me(): Promise<Profile> {
        await guard();
        return {
          id: "11111111-1111-4111-8111-111111111111",
          handle: read().handle ?? "Moody Teapot 4821",
          tag: null,
          linked,
          provider: linked ? "google" : null,
          equipped: equippedMap(read()),
          wins: linked ? 3 : 0,
          matches: linked ? 9 : 0,
        };
      },
      async rename(name: string) {
        await guard();
        const checked = checkDisplayName(name);
        if (!checked.ok) throw new PortError("name_invalid");
        const world = read();
        world.handle = checked.name;
        write(world);
        return { handle: checked.name };
      },
      async history(limit: number) {
        await guard();
        return scenario === "empty" ? [] : read().history.slice(0, limit);
      },
      async streak() {
        await guard();
        return scenario === "empty" ? 0 : 4;
      },
    },
  };
}
