import type { Meta, StoryObj } from "@storybook/react";
import { fixtureRequest } from "../testing/story-data";
import { RequestCard } from "./request-card";

const future = "2099-01-01T00:00:00.000Z";

const meta: Meta<typeof RequestCard> = {
  title: "Doodle Requests/RequestCard",
  component: RequestCard,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof RequestCard>;

export const LiveWithPicture: Story = {
  args: { request: fixtureRequest("live", { drawEndsAt: future }) },
};

export const VotingWithPicture: Story = {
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

export const WithoutPicture: Story = {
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

export const MaxLengthDescription: Story = {
  args: {
    request: fixtureRequest("live", {
      drawEndsAt: future,
      description:
        "Draw the friendliest ghost you can imagine, sitting in a tiny boat on a lake of cocoa, waving at a very surprised pumpkin on the rocky shore.",
    }),
  },
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
