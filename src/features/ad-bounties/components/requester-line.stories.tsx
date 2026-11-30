import type { Meta, StoryObj } from "@storybook/react";
import { RequesterLine } from "./requester-line";

const meta: Meta<typeof RequesterLine> = {
  title: "Doodle Requests/RequesterLine",
  component: RequesterLine,
  args: { name: "Pumpkin Peak Cafe", link: "https://example.com/pumpkin-peak" },
};
export default meta;
type Story = StoryObj<typeof RequesterLine>;

export const WithLink: Story = {};
export const NoLink: Story = { args: { link: null } };
