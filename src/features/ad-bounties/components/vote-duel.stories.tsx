import type { Meta, StoryObj } from "@storybook/react";
import { fixtureDuel } from "../testing/story-data";
import { VoteDuel } from "./vote-duel";

const noop = () => {};

const meta: Meta<typeof VoteDuel> = {
  title: "Doodle Requests/VoteDuel",
  component: VoteDuel,
  parameters: { layout: "padded" },
  args: {
    duel: fixtureDuel(),
    voted: 2,
    isCasting: false,
    backHref: "/board/request-voting",
    onPick: noop,
    onSkip: noop,
    onReport: noop,
  },
};
export default meta;
type Story = StoryObj<typeof VoteDuel>;

export const Ready: Story = {};
export const NoPicture: Story = {
  args: { duel: fixtureDuel({ referenceImage: null }) },
};
export const Casting: Story = { args: { isCasting: true } };
export const Done: Story = { args: { duel: { done: true }, voted: 10 } };
export const PhoneWidth: Story = {
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
