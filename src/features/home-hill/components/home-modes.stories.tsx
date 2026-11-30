import type { Meta, StoryObj } from "@storybook/react";
import { DEMO_DAILY, DEMO_REQUEST, DEMO_ROOMS, FRESH_DAILY } from "../demo";
import { HomeModes } from "./home-modes";

const meta: Meta<typeof HomeModes> = {
  title: "Home/HomeModes",
  component: HomeModes,
  args: { daily: DEMO_DAILY, rooms: DEMO_ROOMS, request: DEMO_REQUEST },
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
};
export default meta;
type Story = StoryObj<typeof HomeModes>;

export const InProgress: Story = {};
export const Fresh: Story = { args: { daily: FRESH_DAILY } };
export const FewRooms: Story = { args: { rooms: DEMO_ROOMS.slice(0, 3) } };
export const Empty: Story = { args: { daily: FRESH_DAILY, rooms: [], request: null } };
export const Done: Story = {
  args: { daily: { results: [4, 6, 3, null, 5, 6, 4], depthM: 256, layer: "Gold Vein" } },
};
