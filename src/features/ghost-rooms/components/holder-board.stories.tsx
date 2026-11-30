import type { Meta, StoryObj } from "@storybook/react";
import { makeTurn } from "../testing/room-fixtures";
import { HolderBoard } from "./holder-board";

const store = { pushOp: () => {}, setGuess: () => {}, submit: () => {} };

const meta: Meta<typeof HolderBoard> = {
  title: "Ghost rooms/HolderBoard",
  component: HolderBoard,
  args: { store, turn: makeTurn(), tombstones: ["cat"], rejectedCount: 0 },
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof HolderBoard>;

export const Blank: Story = {};
export const SubmitRejected: Story = { args: { rejectedCount: 1 } };
