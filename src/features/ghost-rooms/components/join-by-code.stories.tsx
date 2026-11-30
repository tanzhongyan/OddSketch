import type { Meta, StoryObj } from "@storybook/react";
import { JoinByCode } from "./join-by-code";

const meta: Meta<typeof JoinByCode> = {
  title: "Ghost rooms/JoinByCode",
  component: JoinByCode,
  args: { onJoin: () => {} },
};
export default meta;
export const Default: StoryObj<typeof JoinByCode> = {};
