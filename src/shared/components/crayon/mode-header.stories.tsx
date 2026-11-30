import type { Meta, StoryObj } from "@storybook/react";
import { ModeHeader } from "./mode-header";

const meta: Meta<typeof ModeHeader> = {
  title: "Crayon/ModeHeader",
  component: ModeHeader,
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof ModeHeader>;

export const Daily: Story = {
  args: {
    mode: "daily",
    title: "Daily Dig",
    line: (
      <>
        <b className="text-foreground">Solo</b> · new dig in 07:42:10
      </>
    ),
    backHref: "/",
    backLabel: "All modes",
  },
};

export const Multiplayer: Story = {
  args: {
    mode: "multiplayer",
    title: "Ghost Rooms",
    line: (
      <>
        <b className="text-foreground">Live room</b> · Wheels of Doom
      </>
    ),
    backHref: "/",
    backLabel: "Leave room",
  },
};

export const Draw: Story = {
  args: {
    mode: "draw",
    title: "Doodle Requests",
    line: (
      <>
        <b className="text-foreground">Solo</b> · someone asked for a drawing
      </>
    ),
    backHref: "/",
    backLabel: "All modes",
  },
};

export const LongLine: Story = {
  args: {
    mode: "draw",
    title: "Doodle Requests",
    line: (
      <>
        <b className="text-foreground">Solo</b> · a haunted bakery asked for a cupcake wearing a
        tiny witch hat, voting closes Friday
      </>
    ),
    backHref: "/",
    backLabel: "All modes",
  },
};
