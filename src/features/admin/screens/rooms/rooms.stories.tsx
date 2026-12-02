import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { RoomsView } from "./rooms-view";

const meta: Meta<typeof RoomsView> = {
  title: "Admin/Rooms",
  component: RoomsView,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/rooms"
      >
        <Story />
      </AdminShell>
    ),
  ],
  args: {
    rooms: routeFixtures["admin.rooms.list"],
    onRefresh: () => {},
    lookupCode: "ABCD",
    onLookupCodeChange: () => {},
    onLookupSubmit: () => {},
    inspectedCode: "ABCD",
    inspectedRoom: routeFixtures["admin.rooms.get"],
    onCloseRoom: () => {},
    onKickPlayer: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof RoomsView>;

export const PopulatedWithInspector: Story = {
  render: (args) => {
    const [code, setCode] = useState(args.lookupCode);
    return <RoomsView {...args} lookupCode={code} onLookupCodeChange={setCode} />;
  },
};

export const WorkerTimeoutWithLatestState: Story = {
  args: {
    actionError: "The rooms Worker did not answer in time",
  },
};

export const EmptyLobby: Story = {
  args: {
    rooms: [],
    inspectedCode: null,
    inspectedRoom: null,
  },
};
