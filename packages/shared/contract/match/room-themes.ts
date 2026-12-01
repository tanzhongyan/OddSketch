/** Fixed rarity tier of a class in a theme: 1 Crumb, 2 Pebble, 3 Nugget, 4 Crystal, 5 Relic, 6 Moonstone. */
export type Tier = 1 | 2 | 3 | 4 | 5 | 6;

/** A theme a room deals from: classes in rank order, each with its fixed tier. */
export interface RoomTheme {
  readonly id: string;
  readonly prompt: string;
  readonly classes: readonly { readonly label: string; readonly tier: Tier }[];
}

const ranked = (labels: readonly string[], tiers: readonly Tier[]) =>
  labels.map((label, index) => ({ label, tier: tiers[index] ?? 1 }));

const EIGHT: readonly Tier[] = [1, 1, 2, 3, 3, 4, 5, 6];
const NINE: readonly Tier[] = [1, 1, 2, 2, 3, 4, 4, 5, 6];

/** The themes the Room object, the mock room server and the room settings form deal from. */
export const ROOM_THEMES: readonly RoomTheme[] = [
  {
    id: "spk-witch",
    prompt: "What's in the witch's cupboard?",
    classes: ranked(
      ["broom", "mushroom", "cat", "owl", "hat", "hourglass", "key", "teapot", "spider"],
      NINE,
    ),
  },
  {
    id: "spk-storm",
    prompt: "Stormy night out there",
    classes: ranked(
      ["moon", "star", "lightning", "cloud", "tornado", "rain", "mountain", "tree"],
      EIGHT,
    ),
  },
  {
    id: "spk-trick",
    prompt: "Trick or treat haul",
    classes: ranked(
      ["lollipop", "cookie", "donut", "ice_cream", "popsicle", "cake", "birthday_cake", "peanut"],
      EIGHT,
    ),
  },
  {
    id: "ani-barn",
    prompt: "Down on the farm",
    classes: ranked(["cow", "pig", "sheep", "horse", "duck", "rabbit", "barn", "tractor"], EIGHT),
  },
  {
    id: "ani-pets",
    prompt: "Furry friends",
    classes: ranked(
      ["dog", "cat", "lion", "tiger", "mouse", "rabbit", "squirrel", "raccoon"],
      EIGHT,
    ),
  },
];
