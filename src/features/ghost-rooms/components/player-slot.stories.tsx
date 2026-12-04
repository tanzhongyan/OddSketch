import type { Meta, StoryObj } from "@storybook/react";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { fixturePlayers, LONG_HANDLE, makePlayer } from "../testing/room-fixtures";
import { ChangeName } from "./change-name";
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
/** The player's own seat in the lobby, with Change name under the handle. */
export const SelfWithChangeName: Story = {
  args: {
    player: fixturePlayers[0],
    isHost: true,
    isSelf: true,
    action: (
      <ChangeName
        current={fixturePlayers[0]?.handle ?? ""}
        taken={fixturePlayers.slice(1).map((p) => p.handle)}
        refusal={null}
        onSave={async () => null}
      />
    ),
  },
};
/** The room refused the last rename: the reason shows under Change name. */
export const SelfRenameRefused: Story = {
  args: {
    player: fixturePlayers[0],
    isSelf: true,
    action: (
      <ChangeName
        current={fixturePlayers[0]?.handle ?? ""}
        taken={[]}
        refusal={{
          id: 1,
          text: "Names cannot change during a match, so the room still shows your old one.",
        }}
        onSave={async () => null}
      />
    ),
  },
};
export const NotReady: Story = { args: { player: fixturePlayers[1] } };
export const Open: Story = { args: { player: null } };
export const Away: Story = {
  args: { player: makePlayer({ id: "x", handle: "Dot", connected: false }) },
};
export const LongHandle: Story = {
  args: { player: makePlayer({ id: "y", handle: LONG_HANDLE, ready: true }), isHost: true },
};
export const EmojiOnly: Story = { args: { player: makePlayer({ id: "z", handle: "🎃🎃🎃🎃🎃" }) } };
/** Test fixture: one seat per catalogue character, each with a made-up handle. */
export const AllCharacters: Story = {
  render: () => (
    <ul className="m-0 w-80 list-none space-y-2 p-0">
      {CATALOGUE_SEED.filter((c) => c.kind === "character").map((c) => (
        <PlayerSlot key={c.id} player={makePlayer({ id: c.id, handle: c.name, character: c.id })} />
      ))}
    </ul>
  ),
};
export const UnknownCharacter: Story = {
  args: { player: makePlayer({ id: "u", handle: "Nobody", character: "not-a-character" }) },
};
