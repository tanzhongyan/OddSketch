import { type LobbyCard, ROOM_NAMES } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { RoomList } from "./room-list";

const HOSTS = ["Ada", "Bix", "Cy", "Dot", "Eli", "Fay", "Gus", "Hal"];

function sampleCards(count: number): LobbyCard[] {
  return Array.from({ length: count }, (_, i) => {
    const mod = i % 3;
    const code = `SA${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
    return {
      code,
      name: ROOM_NAMES[i] ?? `Room ${i + 1}`,
      hostHandle: HOSTS[i % HOSTS.length] ?? "Ada",
      playerCount: mod === 2 ? 8 : (i % 5) + 1,
      maxPlayers: 8,
      poolSize: (i % 4) + 1,
      phase: mod === 0 ? "lobby" : "playing",
    };
  });
}

const meta: Meta<typeof RoomList> = {
  title: "Ghost rooms/RoomList",
  component: RoomList,
  args: { status: "ready", cards: sampleCards(6), onRetry: () => {} },
};
export default meta;
type Story = StoryObj<typeof RoomList>;

export const Empty: Story = { args: { cards: [] } };
export const One: Story = { args: { cards: sampleCards(1) } };
export const Six: Story = { args: { cards: sampleCards(6) } };
export const Seven: Story = { args: { cards: sampleCards(7) } };
export const Twelve: Story = { args: { cards: sampleCards(12) } };
export const Twenty: Story = { args: { cards: sampleCards(20) } };
export const Loading: Story = { args: { status: "loading", cards: [] } };
export const ErrorState: Story = { name: "Error", args: { status: "error", cards: [] } };
export const Unavailable: Story = { args: { status: "unavailable", cards: [] } };
