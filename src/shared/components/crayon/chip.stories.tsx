import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { Chip } from "./chip";

const meta: Meta<typeof Chip> = {
  title: "Crayon/Chip",
  component: Chip,
};

export default meta;
type Story = StoryObj<typeof Chip>;

export const Unselected: Story = {
  args: { selected: false, onSelectedChange: () => {}, children: "Vote" },
};

export const Selected: Story = {
  args: { selected: true, onSelectedChange: () => {}, children: "Draw" },
};

function PaneChips() {
  const panes = ["Requests", "Draw", "Vote", "Billboard"];
  const [pane, setPane] = useState("Draw");
  return (
    <div className="flex flex-wrap gap-2">
      {panes.map((name) => (
        <Chip key={name} selected={pane === name} onSelectedChange={() => setPane(name)}>
          {name}
        </Chip>
      ))}
    </div>
  );
}

export const Group: Story = { render: () => <PaneChips /> };
