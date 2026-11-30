import type { Meta, StoryObj } from "@storybook/react";
import { LONG_HANDLE, makePlayingState } from "../testing/room-fixtures";
import { ChatPanel } from "./chat-panel";

const lines = makePlayingState().chat;

const meta: Meta<typeof ChatPanel> = {
  title: "Ghost rooms/ChatPanel",
  component: ChatPanel,
  args: { lines, selfId: "u1", onSend: () => true },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ChatPanel>;

export const Busy: Story = {};
export const Empty: Story = { args: { lines: [] } };
export const LongHandleAndText: Story = {
  args: {
    lines: [{ id: 1, from: "u2", handle: LONG_HANDLE, text: "<b>not html</b> ".repeat(8) }],
  },
};
export const Throttled: Story = { args: { onSend: () => false } };
