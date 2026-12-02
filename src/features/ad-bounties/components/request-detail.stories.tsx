import type { Meta, StoryObj } from "@storybook/react";
import { fixturePinned, fixtureRequest } from "../testing/story-data";
import { RequestDetail } from "./request-detail";

const future = "2099-01-01T00:00:00.000Z";

const meta: Meta<typeof RequestDetail> = {
  title: "Doodle Requests/RequestDetail",
  component: RequestDetail,
  parameters: { layout: "padded" },
  args: { pinned: [] },
};
export default meta;
type Story = StoryObj<typeof RequestDetail>;

export const LiveWithPicture: Story = {
  args: { request: fixtureRequest("live", { drawEndsAt: future }) },
};

export const LiveWithoutPicture: Story = {
  args: {
    request: fixtureRequest("live", {
      referenceImage: null,
      requesterName: "Mothball Laundromat",
      requesterLink: null,
      description: "A sneaky sock escaping from a bubbling washing machine.",
      drawEndsAt: future,
    }),
  },
};

export const Voting: Story = {
  args: {
    request: fixtureRequest("voting", {
      requesterName: "Bonebreak Bikes",
      description: "A haunted loaf of bread, mid-escape.",
      referenceImage: {
        url: "/requests/haunted-loaf.webp",
        alt: "A wide-eyed loaf of bread running away on tiny legs with ghostly wisps.",
      },
      voteEndsAt: future,
    }),
  },
};

export const Pinned: Story = {
  args: {
    request: fixtureRequest("pinned", {
      referenceImage: {
        url: "/requests/gloomy-gum.webp",
        alt: "A grumpy purple monster blowing a huge shiny pink bubble-gum bubble.",
      },
    }),
    pinned: [1, 2, 3, 4].map((rank) => fixturePinned(rank)),
  },
};

export const PinnedEmpty: Story = {
  args: { request: fixtureRequest("pinned") },
};

export const LongDescription: Story = {
  args: {
    request: fixtureRequest("live", {
      drawEndsAt: future,
      description:
        "Draw the friendliest ghost you can imagine, sitting in a tiny boat on a lake of cocoa, waving at a very surprised pumpkin on the rocky shore.",
    }),
  },
};
