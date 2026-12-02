import type { Meta, StoryObj } from "@storybook/react";
import type { DrawingController } from "~/features/canvas-engine";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { DrawAdForm } from "./draw-ad-form";

const noop = () => {};

function stubController(
  strokes: DrawingController["strokes"],
  disabled = false,
): DrawingController {
  return {
    canvasProps: { width: 320, height: 240 },
    tool: "pen",
    setTool: noop,
    color: 1,
    setColor: noop,
    size: 2,
    setSize: noop,
    strokes,
    canUndo: strokes.length > 0,
    undo: noop,
    clear: noop,
    limit: null,
    disabled,
    snapshot: () => [...strokes],
    reset: noop,
    recognitionSource: {
      version: () => 0,
      isEmpty: () => strokes.length === 0,
      strokes: () => strokes,
    },
  };
}

const drawn = makeFakeDrawing(5);

const meta: Meta<typeof DrawAdForm> = {
  title: "Doodle Requests/DrawAdForm",
  component: DrawAdForm,
  parameters: { layout: "padded" },
  args: {
    campaignId: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001",
    description: "Draw a ghost enjoying a very large cup of cocoa.",
    referenceImage: {
      url: "/requests/cocoa-ghost.webp",
      alt: "A smiling crayon ghost peeking out of a giant steaming cup of cocoa.",
    },
    requesterName: "Grave Grounds Coffee",
    requesterLink: "https://example.com/grave-grounds",
    controller: stubController([], true),
    msLeft: 30_000,
    started: false,
    onStart: noop,
    onSubmit: noop,
    isSubmitting: false,
    error: null,
    submitted: null,
  },
};
export default meta;
type Story = StoryObj<typeof DrawAdForm>;

export const BeforeStart: Story = {};
export const Drawing: Story = {
  args: { started: true, msLeft: 12_000, controller: stubController(drawn) },
};
export const TimeUp: Story = {
  args: { started: true, msLeft: 0, controller: stubController(drawn, true) },
};
export const Submitting: Story = {
  args: {
    started: true,
    msLeft: 8000,
    isSubmitting: true,
    controller: stubController(drawn, true),
  },
};
export const Submitted: Story = { args: { submitted: { adId: "a", moderationState: "pending" } } };
export const ErrorAlreadyEntered: Story = {
  args: {
    started: true,
    msLeft: 0,
    controller: stubController(drawn, true),
    error: "You already drew this Request",
  },
};
export const ErrorNotAccepting: Story = {
  args: {
    started: true,
    msLeft: 5000,
    controller: stubController(drawn),
    error: "This Request is not accepting drawings",
  },
};
export const LinkRequired: Story = {
  args: {
    started: true,
    msLeft: 0,
    controller: stubController(drawn, true),
    linkNeeded: true,
  },
};
export const NoLink: Story = { args: { requesterLink: null } };
export const NoPicture: Story = {
  args: {
    referenceImage: null,
    description: "A sneaky sock escaping from a bubbling washing machine.",
    requesterName: "Mothball Laundromat",
    requesterLink: null,
  },
};
export const LongDescription: Story = {
  args: {
    description:
      "Draw the friendliest ghost you can imagine, sitting in a tiny boat on a lake of cocoa, waving at a very surprised pumpkin.",
  },
};
export const PhoneWidth: Story = {
  args: { started: true, msLeft: 20_000, controller: stubController(drawn) },
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
