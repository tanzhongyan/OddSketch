import type { RoomSettings } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { roomCategories } from "../lib/categories";
import { PUBLIC_CAP_MESSAGE } from "../lib/lobby-rules";
import { makeSettings } from "../testing/room-fixtures";
import { RoomSettingsForm } from "./room-settings-form";

const categories = roomCategories();
const settings = makeSettings({ categoryPool: categories.slice(0, 2).map((c) => c.id) });

function Controlled(props: React.ComponentProps<typeof RoomSettingsForm>) {
  const [value, setValue] = useState<RoomSettings>(props.settings);
  return <RoomSettingsForm {...props} settings={value} onChange={setValue} />;
}

const meta: Meta<typeof RoomSettingsForm> = {
  title: "Ghost rooms/RoomSettingsForm",
  component: RoomSettingsForm,
  args: { settings, editable: true, categories, onChange: () => {} },
  render: (args) => <Controlled {...args} />,
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof RoomSettingsForm>;

export const Editable: Story = {};
export const ReadOnly: Story = { args: { editable: false } };
export const PointsCapOn: Story = {
  args: { settings: makeSettings({ ...settings, maxPoints: 1000, healPoints: null }) },
};
export const CapReached: Story = {
  args: {
    settings: makeSettings({ ...settings, visibility: "private" }),
    visibilityError: PUBLIC_CAP_MESSAGE,
  },
};
