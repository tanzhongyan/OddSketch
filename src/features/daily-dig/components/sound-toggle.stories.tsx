import type { Meta, StoryObj } from "@storybook/react";
import { SoundToggle } from "./sound-toggle";
import { writeSoundSetting } from "./use-sound-setting";

const meta: Meta<typeof SoundToggle> = {
  title: "Daily dig/SoundToggle",
  component: SoundToggle,
};

export default meta;
type Story = StoryObj<typeof SoundToggle>;

export const Off: Story = {
  beforeEach: () => {
    writeSoundSetting(false);
  },
};

export const On: Story = {
  beforeEach: () => {
    writeSoundSetting(true);
  },
};
