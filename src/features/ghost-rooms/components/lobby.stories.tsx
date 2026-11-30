import type { Meta, StoryObj } from "@storybook/react";
import { roomCategories } from "../lib/categories";
import { selectRole } from "../realtime/room-state";
import {
  eightPlayers,
  fixturePlayers,
  LONG_HANDLE,
  makePlayer,
  makeRoomState,
  makeSettings,
} from "../testing/room-fixtures";
import { Lobby } from "./lobby";

const categories = roomCategories();

function props(
  state = makeRoomState(),
  settings = makeSettings({ categoryPool: categories.slice(0, 3).map((c) => c.id) }),
) {
  const full = {
    ...state,
    settings: state.settings ? { ...state.settings, categoryPool: settings.categoryPool } : null,
  };
  return {
    state: full,
    role: selectRole(full),
    code: "ABCD",
    inviteUrl: "https://oddsketch.example/rooms/ABCD",
    categories,
    hostNotice: null,
    onReady: () => {},
    onStart: () => {},
    onSettings: () => {},
    onChat: () => true,
  } satisfies React.ComponentProps<typeof Lobby>;
}

const meta: Meta<typeof Lobby> = {
  title: "Ghost rooms/Lobby",
  component: Lobby,
  args: props(),
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof Lobby>;

export const Host: Story = {};
export const HostReady: Story = {
  args: props(makeRoomState({ players: fixturePlayers.map((p) => ({ ...p, ready: true })) })),
};
export const Guest: Story = { args: props(makeRoomState({ selfId: "u2" })) };
export const Full8: Story = { args: props(makeRoomState({ players: eightPlayers })) };
export const LongHandle: Story = {
  args: props(
    makeRoomState({
      players: [
        makePlayer({ id: "u1", handle: LONG_HANDLE, ready: true }),
        makePlayer({ id: "u2", handle: "🎃🎃🎃🎃🎃🎃" }),
      ],
    }),
  ),
};
export const AloneInRoom: Story = {
  args: props(makeRoomState({ players: [makePlayer({ id: "u1", handle: "Ada" })] })),
};
export const ChatOff: Story = {
  args: props(makeRoomState({ settings: makeSettings({ chatEnabled: false }) })),
};
export const HostChanged: Story = { args: { ...props(), hostNotice: "Bix" } };
