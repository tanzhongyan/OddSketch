import type { Meta, StoryObj } from "@storybook/react";
import {
  DEMO_DAILY,
  DEMO_REQUEST,
  DEMO_ROOMS,
  DEMO_VOTING_REQUEST,
  FRESH_DAILY,
  makeDemoRooms,
} from "../demo";
import { HomeModes } from "./home-modes";

const meta: Meta<typeof HomeModes> = {
  title: "Home/HomeModes",
  component: HomeModes,
  args: {
    daily: DEMO_DAILY,
    rooms: DEMO_ROOMS,
    request: DEMO_REQUEST,
    supportHref: "/sponsor",
  },
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
};
export default meta;
type Story = StoryObj<typeof HomeModes>;

export const InProgress: Story = {};
export const Fresh: Story = { args: { daily: FRESH_DAILY } };
export const Empty: Story = { args: { daily: FRESH_DAILY, rooms: [], request: null } };
export const Done: Story = {
  args: { daily: { results: [4, 6, 3, null, 5, 6, 4], depthM: 256, layer: "Gold Vein" } },
};

export const Rooms0: Story = { args: { rooms: makeDemoRooms(0) } };
export const Rooms1: Story = { args: { rooms: makeDemoRooms(1) } };
export const Rooms6: Story = { args: { rooms: makeDemoRooms(6) } };
export const Rooms7: Story = { args: { rooms: makeDemoRooms(7) } };
export const Rooms8: Story = { args: { rooms: makeDemoRooms(8) } };
export const Rooms12: Story = { args: { rooms: makeDemoRooms(12) } };
export const Rooms15: Story = { args: { rooms: makeDemoRooms(15) } };
export const Rooms20: Story = { args: { rooms: makeDemoRooms(20) } };

export const DrawingRequestWithPicture: Story = {
  args: { rooms: makeDemoRooms(6), request: DEMO_REQUEST },
};
export const VotingRequest: Story = {
  args: { rooms: makeDemoRooms(6), request: DEMO_VOTING_REQUEST },
};
export const NoRequest: Story = {
  args: { rooms: makeDemoRooms(6), request: null },
};
