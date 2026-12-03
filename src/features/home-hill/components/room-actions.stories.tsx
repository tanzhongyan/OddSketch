import type { LobbyCard } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { makeDemoRooms } from "../demo";
import { RoomActions } from "./room-actions";

const noRooms: LobbyCard[] = [];
// Every demo room at its seat limit, so Quick join finds no open room.
const onlyFull: LobbyCard[] = makeDemoRooms(3).map((room) => ({
  ...room,
  playerCount: room.maxPlayers,
  phase: "lobby",
}));
// One room with seats free, so Quick join goes to it.
const oneOpen: LobbyCard[] = makeDemoRooms(1).map((room) => ({
  ...room,
  playerCount: 3,
  phase: "lobby",
}));

const meta: Meta<typeof RoomActions> = {
  title: "Home/RoomActions",
  component: RoomActions,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
};
export default meta;
type Story = StoryObj<typeof RoomActions>;

export const ZeroRooms: Story = { args: { rooms: noRooms } };
export const OnlyFullRooms: Story = { args: { rooms: onlyFull } };
export const OneOpenRoom: Story = { args: { rooms: oneOpen } };
