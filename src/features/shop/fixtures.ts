import type { AppErrorCode } from "@repo/shared/contract";
import {
  type BuyInput,
  type Cosmetic,
  type CosmeticKind,
  type CosmeticsListOutput,
  type DailyHistory,
  type Equipped,
  type InventoryItem,
  PortError,
  type Ports,
  type Profile,
} from "./ports";

const SCENARIOS = [
  "ok",
  "guest",
  "insufficient_points",
  "sold_out",
  "already_owned",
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

function item(
  id: string,
  kind: CosmeticKind,
  name: string,
  rarity: Cosmetic["rarity"],
  pricePoints: number | null,
  extra: Partial<Pick<Cosmetic, "stock" | "endsAt" | "sponsorTier" | "obtain">> = {},
): Cosmetic {
  return {
    id,
    kind,
    name,
    description: "",
    image: `/cosmetics/${id}.svg`,
    rarity,
    obtain: extra.obtain ?? (pricePoints === null ? "starter" : "points"),
    pricePoints,
    sponsorTier: extra.sponsorTier ?? null,
    stock: extra.stock ?? null,
    endsAt: extra.endsAt ?? null,
    grantsPowerUp: null,
  };
}

const LIMITED_UNTIL = "2027-01-31";
const HALLOWEEN_UNTIL = "2027-10-31";

/** A slice of the `docs/design/cosmetics.md` catalogue: starters, shop items and one of each edge state. */
export const FIXTURE_CATALOGUE: Cosmetic[] = [
  item("wobble-spade", "tool", "Wobble Spade", "common", null),
  item("big-spoon", "tool", "Big Spoon", "common", 300),
  item("sandcastle-scoop", "tool", "Sandcastle Scoop", "limited", 450, {
    stock: 3,
    endsAt: LIMITED_UNTIL,
  }),
  item("pointy-pete", "tool", "Pointy Pete", "rare", 800),
  item("twirly-drill", "tool", "Twirly Drill", "limited", 1100, {
    stock: 0,
    endsAt: LIMITED_UNTIL,
  }),
  item("brrrt-hammer", "tool", "Brrrt Hammer", "epic", 1900),
  item("chonk-digger", "tool", "Chonk Digger", "limited", 2800, {
    stock: 250,
    endsAt: LIMITED_UNTIL,
  }),
  item("candy-corn-pick", "tool", "Candy Corn Pick", "limited", 1200, {
    stock: 500,
    endsAt: HALLOWEEN_UNTIL,
  }),
  item("espresso-auger", "tool", "Espresso Auger", "unobtainable", null, { obtain: "request" }),
  item("spoke-pick", "tool", "Spoke Pick", "unobtainable", null, { obtain: "request" }),
  item("golden-spoon", "tool", "The Golden Spoon", "unobtainable", null, {
    obtain: "sponsor",
    sponsorTier: "sgd-50",
  }),
  item("blobby", "character", "Blobby", "common", null),
  item("lil-cloud", "character", "Lil Cloud", "common", 300),
  item("toast-ghost", "character", "Toast Ghost", "common", 400),
  item("teacup-boo", "character", "Teacup Boo", "rare", 800),
  item("sir-wiggles", "character", "Sir Wiggles", "rare", 1000),
  item("mewsper", "character", "Mewsper", "epic", 1700),
  item("big-bun", "character", "Big Bun", "limited", 2600, { stock: 250, endsAt: LIMITED_UNTIL }),
  item("jack-o-lil", "character", "Jack O'Lil", "limited", 1600, {
    stock: 300,
    endsAt: HALLOWEEN_UNTIL,
  }),
  item("goldie", "character", "Goldie", "unobtainable", null, {
    obtain: "sponsor",
    sponsorTier: "sgd-15",
  }),
  item("plain-crayon", "pen", "Plain Crayon", "common", null),
  item("crumbs", "pen", "Crumbs", "common", 350),
  item("wobble-worm", "pen", "Wobble Worm", "rare", 800),
  item("confetti-pop", "pen", "Confetti Pop", "epic", 1600),
  item("glow-snail", "pen", "Glow Snail", "limited", 2500, { stock: 300, endsAt: LIMITED_UNTIL }),
  item("moonbeam-chalk", "pen", "Moonbeam Chalk", "limited", 1500, {
    stock: 400,
    endsAt: HALLOWEEN_UNTIL,
  }),
  item("doodle-box", "frame", "Doodle Box", "common", null),
  item("washi-tape", "frame", "Washi Tape", "common", 300),
  item("sticker-sheet", "frame", "Sticker Sheet", "rare", 700),
  item("paw-prints", "frame", "Paw Prints", "epic", 1400),
  item("gold-star-chart", "frame", "Gold Star Chart", "limited", 2400, {
    stock: 300,
    endsAt: LIMITED_UNTIL,
  }),
  item("gold-sticker-pack", "frame", "Gold Sticker Pack", "unobtainable", null, {
    obtain: "sponsor",
    sponsorTier: "sgd-5",
  }),
];

const STARTERS = ["wobble-spade", "blobby", "plain-crayon", "doodle-box"];

interface World {
  balance: number;
  inventory: InventoryItem[];
  history: DailyHistory;
}

function initialWorld(scenario: Scenario): World {
  const inventory: InventoryItem[] = STARTERS.map((cosmeticId) => ({
    cosmeticId,
    source: "starter",
    equipped: true,
    revoked: false,
    suspended: false,
  }));
  if (scenario === "ok" || scenario === "slow" || scenario === "already_owned") {
    inventory.push({
      cosmeticId: "toast-ghost",
      source: "shop",
      equipped: false,
      revoked: false,
      suspended: false,
    });
    inventory.push({
      cosmeticId: "washi-tape",
      source: "shop",
      equipped: false,
      revoked: true,
      suspended: false,
    });
  }
  return {
    balance: scenario === "insufficient_points" ? 40 : STARTER_BALANCE,
    inventory,
    history: [
      {
        date: "2026-11-20",
        totalMetres: 245,
        layer: "clay-cellar",
        roundsPlayed: 7,
        assisted: false,
      },
      {
        date: "2026-11-19",
        totalMetres: 96,
        layer: "wormy-soil",
        roundsPlayed: 5,
        assisted: false,
      },
      {
        date: "2026-11-18",
        totalMetres: 180,
        layer: "clay-cellar",
        roundsPlayed: 7,
        assisted: false,
      },
      {
        date: "2026-11-17",
        totalMetres: 281,
        layer: "gem-pocket",
        roundsPlayed: 7,
        assisted: false,
      },
      {
        date: "2026-11-16",
        totalMetres: 42,
        layer: "sunny-lawn",
        roundsPlayed: 3,
        assisted: false,
      },
      {
        date: "2026-11-15",
        totalMetres: 140,
        layer: "junk-drawer",
        roundsPlayed: 6,
        assisted: false,
      },
      {
        date: "2026-11-14",
        totalMetres: 212,
        layer: "bone-attic",
        roundsPlayed: 7,
        assisted: false,
      },
    ],
  };
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const SCENARIO_BUY_ERROR: Partial<Record<Scenario, AppErrorCode>> = {
  insufficient_points: "insufficient_points",
  sold_out: "sold_out",
  already_owned: "already_owned",
  link_required: "link_required",
  guest: "link_required",
};

export interface FixtureOptions {
  scenario?: Scenario;
  store?: () => FixtureStore;
  /** Milliseconds each call waits. `slow` multiplies it. */
  latencyMs?: number;
}

function equippedMap(world: World): Equipped {
  const byKind: Record<string, string> = {};
  for (const entry of world.inventory) {
    const kind = FIXTURE_CATALOGUE.find((c) => c.id === entry.cosmeticId)?.kind;
    if (kind && entry.equipped && !entry.revoked) byKind[kind] = entry.cosmeticId;
  }
  return byKind as Equipped;
}

/** Both ports over one in-memory world saved to the store, so equips survive a reload. */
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

  return {
    shop: {
      async list(): Promise<CosmeticsListOutput> {
        await guard();
        const world = read();
        const soldOut = new Set(
          world.inventory.filter((e) => e.source === "shop").map((e) => e.cosmeticId),
        );
        return {
          catalogue:
            scenario === "empty"
              ? []
              : FIXTURE_CATALOGUE.map((c) =>
                  c.stock !== null && soldOut.has(c.id) && c.stock > 0
                    ? { ...c, stock: c.stock - 1 }
                    : c,
                ),
          inventory: world.inventory,
          balance: world.balance,
        };
      },
      async buy({ cosmeticId }: BuyInput) {
        await guard();
        const code = SCENARIO_BUY_ERROR[scenario];
        if (code) throw new PortError(code);
        const world = read();
        const found = FIXTURE_CATALOGUE.find((c) => c.id === cosmeticId);
        if (!found || found.pricePoints === null) throw new PortError("sold_out");
        if (world.inventory.some((e) => e.cosmeticId === cosmeticId)) {
          throw new PortError("already_owned");
        }
        if (found.stock === 0) throw new PortError("sold_out");
        if (world.balance < found.pricePoints) throw new PortError("insufficient_points");
        const bought: InventoryItem = {
          cosmeticId,
          source: "shop",
          equipped: false,
          revoked: false,
          suspended: false,
        };
        world.balance -= found.pricePoints;
        world.inventory.push(bought);
        write(world);
        return { balance: world.balance, item: bought };
      },
      async equip(cosmeticId: string) {
        await guard();
        const world = read();
        const target = world.inventory.find((e) => e.cosmeticId === cosmeticId && !e.revoked);
        const kind = FIXTURE_CATALOGUE.find((c) => c.id === cosmeticId)?.kind;
        if (!target || !kind) throw new PortError(null, "not owned");
        for (const entry of world.inventory) {
          if (FIXTURE_CATALOGUE.find((c) => c.id === entry.cosmeticId)?.kind === kind) {
            entry.equipped = entry.cosmeticId === cosmeticId;
          }
        }
        write(world);
        return { equipped: equippedMap(world) };
      },
    },
    profile: {
      async me(): Promise<Profile> {
        await guard();
        return {
          id: "11111111-1111-4111-8111-111111111111",
          handle: "Moody Teapot 4821",
          linked,
          provider: linked ? "google" : null,
          equipped: equippedMap(read()),
          wins: linked ? 3 : 0,
          matches: linked ? 9 : 0,
        };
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
