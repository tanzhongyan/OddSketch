import type { Meta, StoryObj } from "@storybook/react";
import { fixtureStandings, standingAda, standingBix } from "../testing/room-fixtures";
import { MatchEnd } from "./match-end";

const meta: Meta<typeof MatchEnd> = {
  title: "Ghost rooms/MatchEnd",
  component: MatchEnd,
  args: {
    end: {
      matchId: "m1",
      reason: "last_standing",
      winnerId: "u1",
      standings: fixtureStandings,
      credited: { u1: 240, u2: 100 },
    },
    selfId: "u1",
    isGuest: false,
    onLink: () => {},
    onAgain: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof MatchEnd>;

export const Winner: Story = {};
export const Saving: Story = {
  args: {
    end: {
      matchId: "m1",
      reason: "last_standing",
      winnerId: "u1",
      standings: fixtureStandings,
      credited: null,
    },
  },
};
export const CappedCredit: Story = {
  args: {
    selfId: "u2",
    end: {
      matchId: "m1",
      reason: "max_points",
      winnerId: "u1",
      standings: fixtureStandings,
      credited: { u1: 240, u2: 20 },
    },
  },
};
export const NoPointsSaved: Story = { args: { selfId: "u3" } };
export const NobodyLeft: Story = {
  args: {
    end: { matchId: "m1", reason: "pool_exhausted", winnerId: null, standings: [], credited: {} },
  },
};
export const Tie: Story = {
  args: {
    end: {
      matchId: "m1",
      reason: "pool_exhausted",
      winnerId: "u1",
      standings: [
        { ...standingAda, place: 1 },
        { ...standingBix, place: 1, points: 240 },
      ],
      credited: { u1: 240, u2: 240 },
    },
  },
};
export const Guest: Story = { args: { isGuest: true, selfId: "u3" } };
