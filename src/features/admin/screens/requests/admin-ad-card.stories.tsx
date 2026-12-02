import { fixtureDrawing, routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { AdminAdCard } from "./admin-ad-card";

const noop = () => {};
const sampleItem = routeFixtures["admin.reviewReports"].items[0] ?? {
  adId: "11111111-1111-4111-8111-111111111101",
  campaignId: "11111111-1111-4111-8111-111111111100",
  reports: 3,
  latestReportAt: "2026-11-20T10:00:00.000Z",
  state: "hidden" as const,
  strokes: fixtureDrawing,
};

const meta: Meta<typeof AdminAdCard> = {
  title: "Admin/ModerationCard",
  component: AdminAdCard,
  args: {
    ad: { ...sampleItem, state: "pending", reports: 0, latestReportAt: null },
    disabled: false,
    onApprove: noop,
    onReject: noop,
    onHide: noop,
    onRestore: noop,
  },
  decorators: [
    (Story) => (
      <main className="max-w-md p-4">
        <h1 className="sr-only">Moderation card</h1>
        <Story />
      </main>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AdminAdCard>;

export const Pending: Story = {};
export const HiddenReported: Story = {
  args: { ad: { ...sampleItem, state: "hidden", reports: 5 } },
};
export const ActiveFocused: Story = {
  args: { active: true, ad: { ...sampleItem, state: "pending", reports: 2 } },
};
export const Busy: Story = { args: { disabled: true } };
