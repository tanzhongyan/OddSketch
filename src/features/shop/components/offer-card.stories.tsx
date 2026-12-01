import {
  POWER_UP_DEFS,
  POWER_UP_SEED_PRICES,
  POWERUP_HELD_MAX,
  type PowerUpId,
} from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import type { PowerUpOffer } from "../ports";
import { OfferCard } from "./offer-card";

const offer = (id: PowerUpId, extra: Partial<PowerUpOffer> = {}): PowerUpOffer => ({
  id,
  ...POWER_UP_DEFS[id],
  modes: [...POWER_UP_DEFS[id].modes],
  pricePoints: POWER_UP_SEED_PRICES[id],
  held: 0,
  freeToday: 0,
  ...extra,
});

const meta: Meta<typeof OfferCard> = {
  title: "Shop/OfferCard",
  component: OfferCard,
  args: {
    onTryOn: () => {},
    onAct: () => {},
    selected: false,
    balance: 520,
    offer: offer("peek"),
    state: "redeemable",
  },
  decorators: [
    (Story) => (
      <div className="max-w-56">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof OfferCard>;

export const Redeemable: Story = {};
export const TooPoor: Story = { args: { state: "too-poor", balance: 40, offer: offer("hint") } };
export const Guest: Story = { args: { state: "guest-redeem" } };
export const Held: Story = { args: { offer: offer("peek", { held: 1 }) } };
export const HeldAtTheCap: Story = {
  args: { state: "held-max", offer: offer("peek", { held: POWERUP_HELD_MAX }) },
};
export const FreeToday: Story = {
  args: { offer: offer("extra_time", { freeToday: 1, held: 2 }) },
};
