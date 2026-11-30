import type { Meta, StoryObj } from "@storybook/react";
import {
  fixtureStandings,
  LONG_HANDLE,
  standingAda,
  standingBix,
  standingCy,
} from "../testing/room-fixtures";
import { Podium } from "./podium";

const meta: Meta<typeof Podium> = {
  title: "Ghost rooms/Podium",
  component: Podium,
  args: { standings: fixtureStandings, selfId: "u2" },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Podium>;

export const Default: Story = {};
export const Tie: Story = {
  args: {
    standings: [
      { ...standingAda, place: 1 },
      { ...standingBix, place: 1, points: 240 },
      { ...standingCy, place: 3 },
    ],
  },
};
export const LongHandle: Story = {
  args: {
    standings: [
      { ...standingAda, handle: LONG_HANDLE },
      { ...standingBix, handle: "🎃🎃🎃🎃🎃" },
    ],
  },
};
