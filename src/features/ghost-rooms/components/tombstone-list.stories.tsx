import type { Meta, StoryObj } from "@storybook/react";
import { TombstoneList } from "./tombstone-list";

const meta: Meta<typeof TombstoneList> = {
  title: "Ghost rooms/TombstoneList",
  component: TombstoneList,
  args: { tombstones: ["cat", "hot_dog", "owl"] },
};
export default meta;
type Story = StoryObj<typeof TombstoneList>;

export const Some: Story = {};
export const Empty: Story = { args: { tombstones: [] } };
