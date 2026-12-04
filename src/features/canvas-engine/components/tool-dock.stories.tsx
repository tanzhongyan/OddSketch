import type { Meta, StoryObj } from "@storybook/react";
import type * as React from "react";
import { PowerUpButton } from "~/features/power-ups";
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

const OWNED_PENS = [
  { id: "crumbs", name: "Crumbs", rarity: "common" as const },
  { id: "rainbow-smear", name: "Rainbow Smear", rarity: "rare" as const },
  { id: "comet-crayon", name: "Comet Crayon", rarity: "limited" as const },
];

function Dock({
  disabled,
  pens,
  selectedPen,
  powerUps,
}: {
  disabled?: boolean;
  pens?: { id: string; name: string; rarity: "common" | "rare" | "limited" }[];
  selectedPen?: string;
  powerUps?: React.ReactNode;
}) {
  const controller = useDrawingCanvas({ disabled });
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <ToolDock controller={controller} pens={pens} selectedPen={selectedPen} powerUps={powerUps} />
      <DrawingCanvas controller={controller} className="max-w-xs" pen={selectedPen} />
    </div>
  );
}

/** Tab reaches every control with a visible ring. Undo and Clear start disabled. */
export const Row: Story = { render: () => <Dock /> };

export const Disabled: Story = { render: () => <Dock disabled /> };

/** Your pens: Plain Crayon, then each owned pen with its rarity border. The equipped pen is pressed. */
export const WithPens: Story = {
  render: () => <Dock pens={OWNED_PENS} selectedPen="rainbow-smear" />,
};

export const NoPensOwned: Story = { render: () => <Dock pens={[]} /> };

/** The power-up control sits at the end of the colour row; it wraps under the colours when the row is full. */
export const WithPowerUps: Story = {
  render: () => (
    <Dock
      powerUps={
        <PowerUpButton
          offers={[]}
          used={false}
          isLinked={false}
          usesLeftToday={3}
          onPick={() => {}}
        />
      }
    />
  ),
};
