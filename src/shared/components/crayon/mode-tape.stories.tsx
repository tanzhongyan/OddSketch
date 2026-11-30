import type { Meta, StoryObj } from "@storybook/react";
import { ModeTape } from "./mode-tape";

const meta: Meta<typeof ModeTape> = {
  title: "Crayon/ModeTape",
  component: ModeTape,
};

export default meta;
type Story = StoryObj<typeof ModeTape>;

export const Daily: Story = { args: { mode: "daily", children: "Daily Dig" } };

export const Multiplayer: Story = { args: { mode: "multiplayer", children: "Ghost Rooms" } };

export const Draw: Story = { args: { mode: "draw", children: "Doodle Requests" } };

export const AllModes: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      <ModeTape mode="daily">Daily Dig</ModeTape>
      <ModeTape mode="multiplayer">Ghost Rooms</ModeTape>
      <ModeTape mode="draw">Doodle Requests</ModeTape>
    </div>
  ),
};
