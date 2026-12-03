import type { Meta, StoryObj } from "@storybook/react";
import { fixturePinned, fixtureStrokes } from "../testing/story-data";
import { BillboardSlot } from "./billboard-slot";

const meta: Meta<typeof BillboardSlot> = {
  title: "Doodle Requests/BillboardSlot",
  component: BillboardSlot,
  args: { ad: fixturePinned(1) },
  decorators: [
    (Story) => (
      <div className="grid max-w-3xl grid-cols-2 gap-4 min-[700px]:grid-cols-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof BillboardSlot>;

export const Large: Story = { args: { size: "2x2" } };
export const Wide: Story = { args: { size: "2x1" } };
export const Small: Story = { args: { size: "1x1" } };
export const DeletedArtist: Story = {
  args: { ad: { ...fixturePinned(2), artistHandle: "Unknown ghost", strokes: fixtureStrokes(7) } },
};

/** Test fixture: each billboard drawing inside a different frame. */
export const Framed: Story = {
  args: { size: "2x2", ad: { ...fixturePinned(1), frame: "washi-tape" } },
};
export const FramedSticker: Story = {
  args: { size: "1x1", ad: { ...fixturePinned(3), frame: "sticker-sheet" } },
};
