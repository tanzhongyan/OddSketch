import type { Meta, StoryObj } from "@storybook/react";
import { SoundToggle } from "~/features/daily-dig";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { RoomScreen } from "./room-screen";

// Storybook has no module mocks, so RoomScreen runs its real hook. Without a realtime Worker the
// hook reports the room unavailable, which still draws the top bar with Sound and "All rooms".
const meta: Meta<typeof RoomScreen> = {
  title: "GhostRooms/RoomScreen",
  component: RoomScreen,
  parameters: { layout: "fullscreen" },
  args: { code: "ABCD" },
};

export default meta;
type Story = StoryObj<typeof RoomScreen>;

export const Unavailable: Story = {};

// The same top bar props as RoomScreen during a live match, so the "Leave room" width is checked
// without a socket.
export const LiveTopBar: StoryObj<typeof ModeHeader> = {
  render: () => (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-2.5 pb-10">
      <ModeHeader
        mode="multiplayer"
        title="Ghost Rooms"
        line={
          <>
            <b className="text-foreground">Live room</b>
            <span className="max-[699px]:hidden">
              {" "}
              · Room ABCD · pass the pumpkin before it pops
            </span>
          </>
        }
        backHref="/rooms"
        backLabel="Leave room"
        extra={<SoundToggle label="Sound" />}
      />
    </main>
  ),
};
