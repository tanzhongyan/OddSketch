import { POWER_UP_DEFS, POWER_UP_SEED_PRICES, type PowerUpId } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import type { PowerUpOffer } from "~/features/shop";
import { PowerUpStock } from "./power-up-stock";

const makeOffer = (id: PowerUpId, held = 0, freeToday = 0): PowerUpOffer => ({
  id,
  ...POWER_UP_DEFS[id],
  modes: [...POWER_UP_DEFS[id].modes],
  pricePoints: POWER_UP_SEED_PRICES[id],
  held,
  freeToday,
});

const meta: Meta<typeof PowerUpStock> = {
  title: "Profile/PowerUpStock",
  component: PowerUpStock,
  args: {
    offers: [makeOffer("peek"), makeOffer("hint"), makeOffer("extra_time")],
  },
};
export default meta;
type Story = StoryObj<typeof PowerUpStock>;

export const None: Story = {};
export const Held: Story = {
  args: {
    offers: [makeOffer("peek", 2, 0), makeOffer("hint", 1, 0), makeOffer("extra_time", 0, 0)],
  },
};
export const FreeToday: Story = {
  args: {
    offers: [makeOffer("peek", 1, 1), makeOffer("hint", 0, 1), makeOffer("extra_time", 0, 1)],
  },
};
