import type { Meta, StoryObj } from "@storybook/react";
import { useDrawingCanvas } from "../hooks/use-drawing-canvas";
import { DrawingCanvas } from "./drawing-canvas";
import { ToolDock } from "./tool-dock";

const meta: Meta<typeof ToolDock> = {
  title: "Canvas engine/ToolDock",
  component: ToolDock,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof ToolDock>;

function Dock({ orientation, disabled }: { orientation?: "row" | "column"; disabled?: boolean }) {
  const controller = useDrawingCanvas({ disabled });
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <ToolDock controller={controller} orientation={orientation} />
      <DrawingCanvas controller={controller} className="max-w-xs" />
    </div>
  );
}

/** Tab reaches every control with a visible ring. Undo and Clear start disabled. */
export const Row: Story = { render: () => <Dock /> };

export const Column: Story = { render: () => <Dock orientation="column" /> };

export const Disabled: Story = { render: () => <Dock disabled /> };
