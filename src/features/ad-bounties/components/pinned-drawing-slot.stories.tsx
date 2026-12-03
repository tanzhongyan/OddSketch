import type { Meta, StoryObj } from "@storybook/react";
import { fixturePinned } from "../testing/story-data";
import { PinnedDrawingSlot } from "./pinned-drawing-slot";

const meta: Meta<typeof PinnedDrawingSlot> = {
  title: "Doodle Requests/PinnedDrawingSlot",
  component: PinnedDrawingSlot,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof PinnedDrawingSlot>;

export const Wide: Story = {
  args: {
    slot: "home-billboard",
    drawing: fixturePinned(1),
    supportHref: "/sponsor",
    onImpression: async () => true,
  },
};

export const Tall: Story = {
  args: {
    slot: "daily-side",
    drawing: fixturePinned(2),
    supportHref: "/sponsor",
    onImpression: async () => true,
  },
};

export const EmptyFallback: Story = {
  args: {
    slot: "home-billboard",
    drawing: null,
    supportHref: "/sponsor",
  },
};

export const ImpressionBlockedFallback: Story = {
  args: {
    slot: "home-billboard",
    drawing: fixturePinned(1),
    supportHref: "/sponsor",
    onImpression: async () => false,
  },
};

/** Test fixture: the same slots with a frame around the drawing. */
export const FramedWide: Story = {
  args: {
    slot: "home-billboard",
    drawing: { ...fixturePinned(1), frame: "crust-frame" },
    supportHref: "/sponsor",
    onImpression: async () => true,
  },
};
export const FramedTall: Story = {
  args: {
    slot: "daily-side",
    drawing: { ...fixturePinned(2), frame: "keyhole-frame" },
    supportHref: "/sponsor",
    onImpression: async () => true,
  },
};
