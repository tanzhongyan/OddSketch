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

export const Ready: Story = { args: { noteDefaultOpen: true } };
export const NoteCollapsed: Story = { args: { noteDefaultOpen: false } };
export const NoPicture: Story = {
  args: { duel: fixtureDuel({ referenceImage: null }), noteDefaultOpen: true },
};
export const Casting: Story = { args: { isCasting: true, noteDefaultOpen: false } };
export const Done: Story = { args: { duel: { done: true }, voted: 10, noteDefaultOpen: false } };
export const PhoneWidth: Story = {
  args: { noteDefaultOpen: true },
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
