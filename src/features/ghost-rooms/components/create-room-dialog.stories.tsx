import type { Meta, StoryObj } from "@storybook/react";
import { roomCategories } from "../lib/categories";
import { CreateRoomDialog } from "./create-room-dialog";

const meta: Meta<typeof CreateRoomDialog> = {
  title: "Ghost rooms/CreateRoomDialog",
  component: CreateRoomDialog,
  args: {
    categories: roomCategories(),
    state: { status: "idle" },
    onCreate: () => {},
    defaultOpen: true,
  },
};
export default meta;
type Story = StoryObj<typeof CreateRoomDialog>;

export const Open: Story = {};
export const Closed: Story = { args: { defaultOpen: false } };
export const Pending: Story = { args: { state: { status: "pending" } } };
export const RateLimited: Story = {
  args: {
    state: {
      status: "error",
      message: "Too many rooms created. Try again in 30 seconds.",
      retryAfterSeconds: 30,
    },
  },
};
export const CapReached: Story = {
  args: {
    state: { status: "cap_reached" },
    onDismissCap: () => {},
  },
};
