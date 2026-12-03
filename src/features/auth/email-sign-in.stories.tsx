import type { Meta, StoryObj } from "@storybook/react";
import { userEvent, within } from "storybook/test";
import { EmailSignIn } from "./email-sign-in";

const meta: Meta<typeof EmailSignIn> = {
  title: "Auth/EmailSignIn",
  component: EmailSignIn,
  decorators: [
    (Story) => (
      <div className="w-[320px] max-w-full p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof EmailSignIn>;

export const Closed: Story = {};

export const SignUp: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByText("or use email"));
  },
};

export const LogIn: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("or use email"));
    await userEvent.click(canvas.getByRole("tab", { name: "Log in" }));
  },
};
