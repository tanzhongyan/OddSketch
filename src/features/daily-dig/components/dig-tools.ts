import { CATALOGUE_SEED } from "~/features/cosmetics";
import type { DigTool } from "./dig-scene";

/** The break line each tool shows when it breaks, keyed by catalogue tool id. */
export const BREAK_QUIRKS: Record<string, string> = {
  "wobble-spade": "the blade chips into three crumbs",
  "big-spoon": "the spoon bends into a sad U",
  "duck-scoop": "the duck lets out one last squeak",
  "sandcastle-scoop": "the tiny flag falls off",
  "pointy-pete": "Pete's face goes cross-eyed",
  "twirly-drill": "the swirl unwinds like a ribbon",
  "map-trowel": "the map flaps away, X and all",
  "brrrt-hammer": "it brrrts itself to a stop",
  "chonk-digger": "the wheel pops off and wobbles away",
  "moon-rock-pick": "the moon rock crumbles to dust",
  "candy-corn-pick": "the candy corn snaps in half",
  "golden-spoon": "the gold flakes off the bow",
  "espresso-auger": "the bit spins off in a puff of steam",
  "spoke-pick": "the spokes ping off one by one",
  "suds-scoop": "it pops into a cloud of bubbles",
  "reaper-scoop": "the pumpkin knob rolls away",
};

const STARTER: DigTool = {
  id: "wobble-spade",
  name: "Wobble Spade",
  breakQuirk: "the blade chips into three crumbs",
};

/** The tool a player digs with. Unknown, character and missing ids give the Wobble Spade. */
export function digToolFor(id: string | null | undefined): DigTool {
  const item = CATALOGUE_SEED.find((row) => row.kind === "tool" && row.id === id);
  if (!item) return STARTER;
  return { id: item.id, name: item.name, breakQuirk: BREAK_QUIRKS[item.id] ?? STARTER.breakQuirk };
}
