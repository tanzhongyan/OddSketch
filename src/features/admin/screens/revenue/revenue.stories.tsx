import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { RevenueView } from "./revenue-view";

const sampleRows = [
  ...routeFixtures["admin.analytics.revenue"],
  {
    month: "2026-11",
    tier: "usd-10" as const,
    currency: "SGD",
    paidCount: 2,
    paidMinor: 10000,
    refundedCount: 0,
    refundedMinor: 0,
    disputedCount: 1,
    disputedMinor: 5000,
    netMinor: 10000,
  },
];

const meta: Meta<typeof RevenueView> = {
  title: "Admin/Revenue",
  component: RevenueView,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/revenue"
      >
        <Story />
      </AdminShell>
    ),
  ],
  args: {
    from: "2026-10-22",
    to: "2026-11-20",
    today: "2026-11-20",
    onRangeChange: () => {},
    rows: sampleRows,
  },
};
export default meta;
type Story = StoryObj<typeof RevenueView>;

export const Populated: Story = {
  render: (args) => {
    const [range, setRange] = useState({ from: args.from, to: args.to });
    return <RevenueView {...args} from={range.from} to={range.to} onRangeChange={setRange} />;
  },
};

export const EmptyNoData: Story = {
  args: { rows: [] },
};

export const Loading: Story = {
  args: { rows: [], loading: true },
};

export const ErrorState: Story = {
  args: {
    rows: [],
    error: {
      message: "Could not read monthly orders.",
      requestId: "req-rev-12",
      code: "INTERNAL_SERVER_ERROR",
    },
    onRetry: () => {},
  },
};
