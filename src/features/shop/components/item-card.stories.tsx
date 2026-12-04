import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "../fixtures";
import type { Cosmetic } from "../ports";
import { ItemCard } from "./item-card";

const pick = (id: string): Cosmetic => {
  const found = FIXTURE_CATALOGUE.find((item) => item.id === id);
  if (!found) throw new Error(`Missing fixture ${id}`);
  return found;
};

const meta: Meta<typeof ItemCard> = {
  title: "Shop/ItemCard",
  component: ItemCard,
  args: {
    onTryOn: () => {},
    onAct: () => {},
    selected: false,
    balance: 520,
    item: pick("big-spoon"),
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
type Story = StoryObj<typeof ItemCard>;

export const Redeemable: Story = {};
export const TriedOn: Story = { args: { selected: true } };
export const TriedOnDark: Story = { args: { selected: true }, globals: { theme: "dark" } };
export const TooPoor: Story = { args: { state: "too-poor", item: pick("pointy-pete") } };
export const Guest: Story = { args: { state: "guest-redeem" } };
export const Owned: Story = { args: { state: "owned", item: pick("toast-ghost") } };
export const Equipped: Story = {
  args: { state: "equipped", item: pick("wobble-spade"), starter: true },
};
export const EquippedEpicDark: Story = {
  args: { state: "equipped", item: pick("paw-prints") },
  globals: { theme: "dark" },
};
export const Refunded: Story = { args: { state: "revoked", item: pick("sticker-sheet") } };
export const OnHold: Story = { args: { state: "suspended", item: pick("gold-sticker-pack") } };
export const Sponsor: Story = { args: { state: "sponsor", item: pick("goldie") } };
/** The featured shop tile of a sponsor item: two columns wide and one row tall from 700 px. */
export const SponsorFeature: Story = {
  args: { state: "sponsor", item: pick("goldie"), feature: true },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
};
export const SponsorFeatureDark: Story = {
  ...SponsorFeature,
  globals: { theme: "dark" },
};
export const SponsorFeatureTriedOn: Story = {
  ...SponsorFeature,
  args: { state: "owned", item: pick("goldie"), feature: true, selected: true },
};
export const RequestPrize: Story = { args: { state: "request", item: pick("espresso-auger") } };
export const EventOnly: Story = { args: { state: "event", item: pick("playtester-ribbon") } };
export const SoldOut: Story = {
  args: { state: "sold-out", item: { ...pick("moon-rock-pick"), stock: 0 } },
};
export const Ended: Story = { args: { state: "ended", item: pick("candy-corn-pick") } };
export const LimitedWithStock: Story = {
  args: { state: "too-poor", item: pick("chonk-digger") },
};
export const GrantsPowerUp: Story = {
  args: { state: "too-poor", item: pick("peekaboo-owl") },
};
export const InInventory: Story = {
  args: { state: "owned", item: pick("hourglass-pencil"), onTryOn: undefined },
};
