import type { Meta, StoryObj } from "@storybook/react";
import { STEP_UP_ERROR_MESSAGE } from "../hooks/use-admin-gate";
import { AdminStepUpView } from "./admin-step-up";

const SAMPLE_QR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="160" height="160"><rect width="100" height="100" fill="white"/><rect x="10" y="10" width="25" height="25" fill="black"/><rect x="65" y="10" width="25" height="25" fill="black"/><rect x="10" y="65" width="25" height="25" fill="black"/><rect x="44" y="44" width="12" height="12" fill="black"/><rect x="65" y="65" width="12" height="12" fill="black"/><rect x="78" y="78" width="12" height="12" fill="black"/></svg>`;
const noop = () => {};

const meta: Meta<typeof AdminStepUpView> = {
  title: "Admin/AdminStepUp",
  component: AdminStepUpView,
  args: {
    code: "",
    copied: false,
    onCodeChange: noop,
    onSubmit: noop,
    onCopySecret: noop,
    onRetryOpen: noop,
  },
};
export default meta;
type Story = StoryObj<typeof AdminStepUpView>;

export const Idle: Story = {
  args: { state: { kind: "idle" } },
  decorators: [
    (Story) => (
      <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-12 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="text-muted-foreground">That address does not exist or moved.</p>
        <Story />
      </main>
    ),
  ],
};

export const Enrol: Story = {
  args: {
    state: {
      kind: "enrol",
      factorId: "factor-1",
      qrCode: SAMPLE_QR_SVG,
      secret: "JBSWY3DPEHPK3PXP",
      verifying: false,
      error: null,
    },
    code: "123",
  },
};

export const EnrolCopied: Story = {
  args: {
    state: {
      kind: "enrol",
      factorId: "factor-1",
      qrCode: SAMPLE_QR_SVG,
      secret: "JBSWY3DPEHPK3PXP",
      verifying: false,
      error: null,
    },
    code: "123456",
    copied: true,
  },
};

export const Challenge: Story = {
  args: {
    state: {
      kind: "challenge",
      factorId: "factor-1",
      verifying: false,
      error: null,
    },
    code: "482910",
  },
};

export const Verifying: Story = {
  args: {
    state: {
      kind: "challenge",
      factorId: "factor-1",
      verifying: true,
      error: null,
    },
    code: "482910",
  },
};

export const ErrorState: Story = {
  args: {
    state: {
      kind: "challenge",
      factorId: "factor-1",
      verifying: false,
      error: STEP_UP_ERROR_MESSAGE,
    },
    code: "000000",
  },
};

export const Opening: Story = {
  args: {
    state: {
      kind: "opening",
      error: null,
    },
  },
};
