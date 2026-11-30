import type { Meta, StoryObj } from "@storybook/react";
import { fixturePlayers, LONG_HANDLE, makePlayer } from "../testing/room-fixtures";
import { PlayerSlot } from "./player-slot";

const meta: Meta<typeof PlayerSlot> = {
  title: "Ghost rooms/PlayerSlot",
  component: PlayerSlot,
  decorators: [
    (Story) => (
      <ul className="m-0 w-80 list-none p-0">
        <Story />
      </ul>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof PlayerSlot>;

export const HostSelf: Story = { args: { player: fixturePlayers[0], isHost: true, isSelf: true } };
export const NotReady: Story = { args: { player: fixturePlayers[1] } };
export const Open: Story = { args: { player: null } };
export const Away: Story = {
  args: { player: makePlayer({ id: "x", handle: "Dot", connected: false }) },
};
export const LongHandle: Story = {
  args: { player: makePlayer({ id: "y", handle: LONG_HANDLE, ready: true }), isHost: true },
};
export const EmojiOnly: Story = { args: { player: makePlayer({ id: "z", handle: "🎃🎃🎃🎃🎃" }) } };
