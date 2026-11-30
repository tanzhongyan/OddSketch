import type { Meta, StoryObj } from "@storybook/react";
import type { ResultView } from "../realtime/room-state";
import { TurnResult } from "./turn-result";

const accepted: ResultView = {
  turnId: "t1",
  outcome: "confirmed",
  holderId: "u1",
  holderHandle: "Ada",
  label: "hot_dog",
  gained: 140,
  heartsAfter: 2,
  out: [],
  at: 0,
};

const meta: Meta<typeof TurnResult> = {
  title: "Ghost rooms/TurnResult",
  component: TurnResult,
  args: { result: accepted },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof TurnResult>;

export const Accepted: Story = {};
export const AcceptedNoBonus: Story = { args: { result: { ...accepted, gained: 100 } } };
export const Burnt: Story = {
  args: { result: { ...accepted, outcome: "timed_out", label: null, gained: 0, heartsAfter: 1 } },
};
export const BurntAndOut: Story = {
  args: {
    result: {
      ...accepted,
      outcome: "timed_out",
      label: null,
      gained: 0,
      heartsAfter: 0,
      out: ["u1"],
    },
  },
};
