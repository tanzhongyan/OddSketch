import { fixtureDrawing, routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { AdminShell } from "../../components/admin-shell";
import { AdminAdQueue } from "./admin-ad-queue";

const noop = () => {};
const base = routeFixtures["admin.reviewReports"].items[0] ?? {
  adId: "11111111-1111-4111-8111-111111111101",
  campaignId: "11111111-1111-4111-8111-111111111100",
  reports: 3,
  latestReportAt: "2026-11-20T10:00:00.000Z",
  state: "hidden" as const,
  strokes: fixtureDrawing,
};

const meta: Meta<typeof AdminAdQueue> = {
  title: "Admin/ModerationQueue",
  component: AdminAdQueue,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/requests/queue"
      >
        <h1 className="m-0 font-heading text-4xl">Moderation queue</h1>
        <Story />
      </AdminShell>
    ),
  ],
  args: {
    disabled: false,
    onApprove: noop,
    onReject: noop,
    onHide: noop,
    onRestore: noop,
  },
};
export default meta;
type Story = StoryObj<typeof AdminAdQueue>;

export const Populated: Story = {
  args: {
    reports: [
      { ...base, adId: "11111111-1111-4111-8111-111111111101", state: "hidden", reports: 5 },
      { ...base, adId: "11111111-1111-4111-8111-111111111102", state: "pending", reports: 2 },
    ],
  },
};

export const Empty: Story = {
  args: { reports: [] },
};
