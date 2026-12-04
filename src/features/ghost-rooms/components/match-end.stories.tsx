import type { Meta, StoryObj } from "@storybook/react";
import { fixtureStandings, ids, standingAda, standingBix } from "../testing/room-fixtures";
import { MatchEnd } from "./match-end";

const meta: Meta<typeof MatchEnd> = {
  title: "Ghost rooms/MatchEnd",
  component: MatchEnd,
  args: {
    end: {
      matchId: "m1",
      reason: "last_standing",
      winnerId: ids.u1,
      standings: fixtureStandings,
      credited: { [ids.u1]: 240, [ids.u2]: 100 },
    },
    selfId: ids.u1,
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
      winnerId: ids.u1,
      standings: fixtureStandings,
      credited: null,
    },
  },
};
export const CappedCredit: Story = {
  args: {
    selfId: ids.u2,
    end: {
      matchId: "m1",
      reason: "max_points",
      winnerId: ids.u1,
      standings: fixtureStandings,
      credited: { [ids.u1]: 240, [ids.u2]: 20 },
    },
  },
};
export const NoPointsSaved: Story = { args: { selfId: ids.u3 } };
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
      winnerId: ids.u1,
      standings: [
        { ...standingAda, place: 1 },
        { ...standingBix, place: 1, points: 240 },
      ],
      credited: { [ids.u1]: 240, [ids.u2]: 240 },
    },
  },
};
export const Guest: Story = { args: { isGuest: true, selfId: ids.u3 } };
