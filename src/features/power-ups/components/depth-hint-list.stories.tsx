import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { type HintRow, hintRows } from "../effects";
import { DepthHintList } from "./depth-hint-list";

const SAMPLE_CLASSES = [
  { label: "aircraft carrier", tier: 6 },
  { label: "submarine", tier: 5 },
  { label: "hot air balloon", tier: 4 },
  { label: "helicopter", tier: 3 },
  { label: "sailboat", tier: 2 },
  { label: "bicycle", tier: 1 },
] as const;

function InteractiveDepthHint({ rows }: { rows: HintRow[] }) {
  const [open, setOpen] = useState(true);
  if (!open) {
    return (
      <p data-testid="hint-closed" className="m-0 font-bold">
        Depth hint closed
      </p>
    );
  }
  return <DepthHintList rows={rows} onClose={() => setOpen(false)} />;
}

const meta: Meta<{ rows: HintRow[] }> = {
  title: "PowerUps/DepthHintList",
  render: ({ rows }) => <InteractiveDepthHint rows={rows} />,
  args: { rows: hintRows(SAMPLE_CLASSES) },
};
export default meta;
type Story = StoryObj<{ rows: HintRow[] }>;

export const DailyTheme: Story = {};
export const RoomWithTombstones: Story = {
  args: {
    rows: hintRows(SAMPLE_CLASSES, new Set(["aircraft carrier", "helicopter"])),
  },
};
