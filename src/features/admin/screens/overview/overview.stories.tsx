import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { OverviewView } from "./overview-view";

const sampleDays = [
  ...routeFixtures["admin.analytics.overview"],
  {
    date: "2026-11-19",
    dailyDiggers: 38,
    firstTimePlayers: 12,
    activationRate: 0.583,
    shareRate: 0.21,
    roomMatchesFinished: 6,
    requestVotesCast: 72,
  },
  {
    date: "2026-11-18",
    dailyDiggers: null,
    firstTimePlayers: null,
    activationRate: null,
    shareRate: null,
    roomMatchesFinished: null,
    requestVotesCast: null,
  },
];

const meta: Meta<typeof OverviewView> = {
  title: "Admin/Overview",
  component: OverviewView,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="super_admin"
        currentPath="/admin"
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
    days: sampleDays,
    labelDate: "2026-11-20",
    labelRound: 1,
    onLabelDateChange: () => {},
    onLabelRoundChange: () => {},
    topLabels: [
      ...routeFixtures["admin.analytics.topLabels"],
      { label: "hot_dog", count: 24 },
      { label: "campfire", count: 14 },
    ],
    ads: [
      ...routeFixtures["admin.analytics.ads"],
      {
        date: "2026-11-19",
        slot: "daily-footer",
        impressions: 84,
        houseCards: 9,
        houseCardRate: 0.107,
      },
    ],
  },
};
export default meta;
type Story = StoryObj<typeof OverviewView>;

export const Populated: Story = {
  render: (args) => {
    const [range, setRange] = useState({ from: args.from, to: args.to });
    const [labelDate, setLabelDate] = useState(args.labelDate);
    const [labelRound, setLabelRound] = useState(args.labelRound);
    return (
      <OverviewView
        {...args}
        from={range.from}
        to={range.to}
        onRangeChange={setRange}
        labelDate={labelDate}
        labelRound={labelRound}
        onLabelDateChange={setLabelDate}
        onLabelRoundChange={setLabelRound}
      />
    );
  },
};

export const EmptyNoData: Story = {
  args: {
    days: [],
    topLabels: [],
    ads: [],
  },
};

export const Loading: Story = {
  args: {
    days: [],
    daysLoading: true,
    topLabels: [],
    topLabelsLoading: true,
    ads: [],
    adsLoading: true,
  },
};

export const ErrorState: Story = {
  args: {
    days: [],
    daysError: {
      message: "Analytics query timed out.",
      requestId: "req-analytics-001",
      code: "INTERNAL_SERVER_ERROR",
    },
    onRetryDays: () => {},
  },
};
