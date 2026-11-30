import type { Meta, StoryObj } from "@storybook/react";
import { RoomNotice } from "./room-notice";

const meta: Meta<typeof RoomNotice> = {
  title: "Ghost rooms/RoomNotice",
  component: RoomNotice,
  args: { kind: "gone", onReload: () => {} },
};
export default meta;
type Story = StoryObj<typeof RoomNotice>;

export const Gone: Story = {};
export const Outdated: Story = { args: { kind: "outdated" } };
export const Unavailable: Story = { args: { kind: "unavailable" } };
export const Joining: Story = { args: { kind: "joining" } };
export const Reconnecting: Story = { args: { kind: "reconnecting" } };
