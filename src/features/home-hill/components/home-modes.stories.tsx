import type { Meta, StoryObj } from "@storybook/react";
import { type PinnedDrawing, PinnedDrawingSlot } from "~/features/ad-bounties";
import { makeFakeDrawing } from "~/features/canvas-engine";
import {
  DEMO_DAILY,
  DEMO_REQUEST,
  DEMO_ROOMS,
  DEMO_VOTING_REQUEST,
  FRESH_DAILY,
  makeDemoRooms,
} from "../demo";
import { HomeModes, type HomeModesProps } from "./home-modes";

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
export const Rooms12: Story = { args: { rooms: makeDemoRooms(12) } };
export const Rooms15: Story = { args: { rooms: makeDemoRooms(15) } };
export const Rooms20: Story = { args: { rooms: makeDemoRooms(20) } };
export const Rooms3: Story = { args: { rooms: makeDemoRooms(3) } };

export const DrawingRequestWithPicture: Story = {
  args: { rooms: makeDemoRooms(6), request: DEMO_REQUEST },
};
export const VotingRequest: Story = {
  args: { rooms: makeDemoRooms(6), request: DEMO_VOTING_REQUEST },
};
export const NoRequest: Story = {
  args: { rooms: makeDemoRooms(6), request: null },
};

/** A pinned drawing at the given rank, built from the canvas engine fake drawing. */
function fixturePinned(rank: number): PinnedDrawing {
  return {
    id: `home-story-pinned-${rank}`,
    campaignId: "home-story-campaign",
    rank,
    place: rank <= 3 ? rank : null,
    strokes: makeFakeDrawing(rank).map((s) => ({
      color: s.color,
      size: s.size,
      points: s.points.map(([x, y, t]) => [x, y, t] as [number, number, number]),
    })),
    requesterName: "Grave Grounds Coffee",
    requesterLink: "https://example.com/grave-grounds",
    artistHandle: "Mossy Ghost",
    artistCharacter: "blobby",
  };
}

/** Pinned drawings for the three home billboards: 0, 1 or 3 pinned, in pinned order. */
function pinnedBoards(count: 0 | 1 | 3): Pick<HomeModesProps, "billboardSlot" | "skyA" | "skyB"> {
  const drawing = (rank: number) => (count >= rank ? fixturePinned(rank) : null);
  return {
    billboardSlot: (
      <PinnedDrawingSlot
        slot="home-billboard"
        drawing={drawing(1)}
        supportHref="/sponsor"
        onImpression={async () => true}
      />
    ),
    skyA: (
      <PinnedDrawingSlot
        slot="home-sky-a"
        drawing={drawing(2)}
        supportHref="/sponsor"
        onImpression={async () => true}
      />
    ),
    skyB: (
      <PinnedDrawingSlot
        slot="home-sky-b"
        drawing={drawing(3)}
        supportHref="/sponsor"
        onImpression={async () => true}
      />
    ),
  };
}

/** Pinned-drawing states. The check run sets the width (390, 1180, 1440, 1700px) and light or dark. */
export const Pinned0: Story = { args: { ...pinnedBoards(0) } };
export const Pinned1: Story = { args: { ...pinnedBoards(1) } };
export const Pinned3: Story = { args: { ...pinnedBoards(3) } };
export const Pinned3NoRooms: Story = { args: { ...pinnedBoards(3), rooms: [] } };
export const Pinned3ManyRooms: Story = { args: { ...pinnedBoards(3), rooms: makeDemoRooms(20) } };
export const Pinned3ThreeRooms: Story = { args: { ...pinnedBoards(3), rooms: makeDemoRooms(3) } };
