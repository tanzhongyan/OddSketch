import type { Meta, StoryObj } from "@storybook/react";
import { AdSlot } from "./ad-slot";

const meta: Meta<typeof AdSlot> = {
  title: "Shared/AdSlot",
  component: AdSlot,
};

export default meta;
type Story = StoryObj<typeof AdSlot>;

export const WideHouseCard: Story = {
  args: {
    slot: "home-billboard",
    drawing: null,
    supportHref: "/sponsor",
  },
};

export const TallHouseCard: Story = {
  args: {
    slot: "daily-side",
    drawing: null,
    supportHref: "/sponsor",
  },
};

export const SupportFlagOff: Story = {
  args: {
    slot: "home-billboard",
    drawing: null,
    supportHref: null,
  },
};

export const TwoSlotsOneHouseAndOneBoard: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <AdSlot slot="daily-bottom" drawing={null} supportHref="/sponsor" />
      <AdSlot slot="home-billboard" drawing={null} supportHref="/sponsor" />
    </div>
  ),
};

export const PinnedDrawingAccepted: Story = {
  args: {
    slot: "home-billboard",
    supportHref: "/sponsor",
    drawing: (
      <div className="flex h-full items-center gap-3 px-3 py-2">
        <div className="flex h-[102px] w-[136px] shrink-0 items-center justify-center rounded-md border-2 border-border bg-secondary font-heading text-xl">
          4:3 art
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 font-bold">Drawn by @crypt_kitten</p>
          <p className="m-0 text-sm text-muted-foreground">Requested by Grave Grounds Coffee</p>
        </div>
      </div>
    ),
    onImpression: async () => true,
  },
};
