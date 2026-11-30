import type { Meta, StoryObj } from "@storybook/react";
import { CrayonButton } from "./crayon-button";

const meta: Meta<typeof CrayonButton> = {
  title: "Crayon/CrayonButton",
  component: CrayonButton,
  args: { children: "Start digging" },
};

export default meta;
type Story = StoryObj<typeof CrayonButton>;

export const Primary: Story = { args: { tone: "primary" } };

export const Daily: Story = { args: { tone: "daily", children: "Continue round 3" } };

export const Multiplayer: Story = { args: { tone: "multiplayer", children: "Create room" } };

export const Draw: Story = { args: { tone: "draw", children: "Draw it" } };

export const Secondary: Story = { args: { tone: "secondary", children: "Vote on drawings" } };

export const Large: Story = { args: { size: "lg", children: "Continue round 3" } };

export const Disabled: Story = { args: { disabled: true, children: "Draw something" } };

export const AllStates: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-4">
        <CrayonButton tone="primary">Primary</CrayonButton>
        <CrayonButton tone="daily">Daily</CrayonButton>
        <CrayonButton tone="multiplayer">Multiplayer</CrayonButton>
        <CrayonButton tone="draw">Draw</CrayonButton>
        <CrayonButton tone="secondary">Secondary</CrayonButton>
      </div>
      <div className="flex flex-wrap gap-4">
        <CrayonButton size="lg">Large</CrayonButton>
        <CrayonButton disabled>Disabled</CrayonButton>
      </div>
    </div>
  ),
};
