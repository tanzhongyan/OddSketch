import type { PowerUpOffer } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { PowerUpButton } from "~/features/power-ups";
import { makeTurn } from "../testing/room-fixtures";
import { HolderBoard } from "./holder-board";

const store = { pushOp: () => {}, setGuess: () => {}, submit: () => {} };
const ROOM_OFFERS: PowerUpOffer[] = [
  {
    id: "peek",
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 150,
    held: 0,
    freeToday: 0,
  },
  {
    id: "hint",
    name: "Depth hint",
    effect: "See how deep every answer in this theme digs.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 100,
    held: 0,
    freeToday: 0,
  },
];

const meta: Meta<typeof HolderBoard> = {
  title: "Ghost rooms/HolderBoard",
  component: HolderBoard,
  args: { store, turn: makeTurn(), tombstones: ["cat"], rejectedCount: 0 },
  decorators: [
    (Story) => (
      <div className="max-w-3xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof HolderBoard>;

export const Blank: Story = {};
/** The Holder's equipped pen. Shots draw a stroke with the mouse; the effect shows after pen-up. */
export const WithPen: Story = { args: { pen: "comet-crayon" } };
export const SubmitRejected: Story = { args: { rejectedCount: 1 } };
export const WithPowerUp: Story = {
  args: {
    powerUpSlot: (
      <PowerUpButton
        offers={ROOM_OFFERS}
        used={false}
        usedLabel="Used this turn"
        isLinked
        usesLeftToday={3}
        onPick={() => {}}
      />
    ),
  },
};
export const UsedThisTurn: Story = {
  args: {
    powerUpSlot: (
      <PowerUpButton
        offers={ROOM_OFFERS}
        used
        usedLabel="Used this turn"
        isLinked
        usesLeftToday={2}
        onPick={() => {}}
      />
    ),
  },
};
export const PowerUpRejected: Story = {
  args: {
    powerUpAlert: "That power-up was not used. You get it back.",
  },
};
