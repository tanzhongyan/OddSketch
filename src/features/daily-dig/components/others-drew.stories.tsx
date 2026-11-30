import type { Meta, StoryObj } from "@storybook/react";
import { sampleDistribution } from "../run/fixtures";
import { OthersDrew } from "./others-drew";

const meta: Meta<typeof OthersDrew> = {
  title: "Daily dig/OthersDrew",
  component: OthersDrew,
  args: {
    distribution: sampleDistribution(),
    status: "success",
    prompt: "Down on the farm",
    yourLabel: null,
    nextLabel: "Next round",
    onRetry: () => {},
    onNext: () => {},
    className: "max-w-md",
  },
};

export default meta;
type Story = StoryObj<typeof OthersDrew>;

export const Default: Story = {};
export const YourLabelMarked: Story = { args: { yourLabel: "pig" } };
export const Empty: Story = {
  args: {
    distribution: sampleDistribution({
      total: 1,
      top: [{ label: "cow", count: 1, percent: 100 }],
      other: { count: 0, percent: 0 },
    }),
  },
};
export const Loading: Story = { args: { status: "pending", distribution: undefined } };
export const LoadFailed: Story = { args: { status: "error", distribution: undefined } };
export const LastRound: Story = { args: { nextLabel: "See your dig" } };
