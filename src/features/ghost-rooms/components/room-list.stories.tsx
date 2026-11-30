import type { Meta, StoryObj } from "@storybook/react";
import { lobbyCards } from "../testing/room-fixtures";
import { RoomList } from "./room-list";

const meta: Meta<typeof RoomList> = {
  title: "Ghost rooms/RoomList",
  component: RoomList,
  args: { status: "ready", cards: lobbyCards, onRetry: () => {} },
};
export default meta;
type Story = StoryObj<typeof RoomList>;

export const Ready: Story = {};
export const Loading: Story = { args: { status: "loading", cards: [] } };
export const Empty: Story = { args: { cards: [] } };
export const LoadFailed: Story = { args: { status: "error", cards: [] } };
