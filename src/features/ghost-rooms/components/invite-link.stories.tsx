import type { Meta, StoryObj } from "@storybook/react";
import { InviteLink } from "./invite-link";

const meta: Meta<typeof InviteLink> = {
  title: "Ghost rooms/InviteLink",
  component: InviteLink,
  args: { url: "https://oddsketch.example/rooms/ABCD", code: "ABCD" },
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
export const Default: StoryObj<typeof InviteLink> = {};
