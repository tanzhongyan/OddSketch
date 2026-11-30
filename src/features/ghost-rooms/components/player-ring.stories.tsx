import type { Meta, StoryObj } from "@storybook/react";
import { eightPlayers, fixturePlayers, LONG_HANDLE, makePlayer } from "../testing/room-fixtures";
import { FuseBalloon } from "./fuse-balloon";
import { PlayerRing } from "./player-ring";

const balloon = <FuseBalloon share={0.3} fuseMs={15000} />;

const meta: Meta<typeof PlayerRing> = {
  title: "Ghost rooms/PlayerRing",
  component: PlayerRing,
  args: { players: fixturePlayers, holderId: "u1", selfId: "u2", maxHearts: 3, children: balloon },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof PlayerRing>;

export const Three: Story = {};
export const Eight: Story = { args: { players: eightPlayers, holderId: "u4" } };
export const OneOut: Story = {
  args: {
    players: [
      ...fixturePlayers.slice(0, 2),
      makePlayer({ id: "u3", handle: "Cy", hearts: 0, out: true }),
    ],
  },
};
export const LongHandle: Story = {
  args: {
    players: [
      makePlayer({ id: "u1", handle: LONG_HANDLE }),
      makePlayer({ id: "u2", handle: "🎃🎃🎃🎃🎃🎃" }),
    ],
  },
};
