import { POWER_UP_DEFS, POWER_UP_SEED_PRICES } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "../fixtures";
import type { Cosmetic, PowerUpOffer } from "../ports";
import { cosmeticEntry, itemAction, lookOf, offerEntry } from "../view-model";
import { sceneOf } from "./cosmetic-scene";
import { TryItOn } from "./try-it-on";

const pick = (id: string): Cosmetic => {
  const found = FIXTURE_CATALOGUE.find((item) => item.id === id);
  if (!found) throw new Error(`Missing fixture ${id}`);
  return found;
};

const bigSpoon = pick("big-spoon");
const scene = sceneOf(lookOf(FIXTURE_CATALOGUE, {}, bigSpoon));

const peekOffer: PowerUpOffer = {
  id: "peek",
  ...POWER_UP_DEFS.peek,
  modes: [...POWER_UP_DEFS.peek.modes],
  pricePoints: POWER_UP_SEED_PRICES.peek,
  held: 1,
  freeToday: 1,
};

const meta: Meta<typeof TryItOn> = {
  title: "Shop/TryItOn",
  component: TryItOn,
  args: {
    entry: cosmeticEntry(bigSpoon),
    action: itemAction(bigSpoon, "redeemable", 520),
    look: scene.look,
    lookLabel: scene.label,
    onAct: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-80">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof TryItOn>;

export const CosmeticPreview: Story = {};

export const OfferPreview: Story = {
  args: {
    entry: offerEntry(peekOffer),
    action: itemAction(peekOffer, "redeemable", 520),
    look: undefined,
    lookLabel: undefined,
  },
};

export const PhoneCollapsed: Story = {
  args: { defaultCollapsed: true },
};
