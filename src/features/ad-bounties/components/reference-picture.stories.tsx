import type { Meta, StoryObj } from "@storybook/react";
import { ReferencePicture } from "./reference-picture";

const meta: Meta<typeof ReferencePicture> = {
  title: "Doodle Requests/ReferencePicture",
  component: ReferencePicture,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ReferencePicture>;

export const LargeWithImage: Story = {
  args: {
    image: {
      url: "/requests/cocoa-ghost.webp",
      alt: "A smiling crayon ghost peeking out of a giant steaming cup of cocoa.",
    },
    size: "large",
  },
};

export const LargeWithoutImage: Story = {
  args: {
    image: null,
    size: "large",
  },
};

export const ThumbWithImage: Story = {
  args: {
    image: {
      url: "/requests/haunted-loaf.webp",
      alt: "A wide-eyed loaf of bread running away on tiny legs with ghostly wisps.",
    },
    size: "thumb",
  },
};

export const ThumbWithoutImage: Story = {
  args: {
    image: null,
    size: "thumb",
  },
};
