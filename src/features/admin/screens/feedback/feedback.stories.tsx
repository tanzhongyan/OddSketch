import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { type FeedbackHandledFilter, type FeedbackKind, FeedbackView } from "./feedback-view";

const meta: Meta<typeof FeedbackView> = {
  title: "Admin/Feedback",
  component: FeedbackView,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/feedback"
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
    kindFilter: "all",
    onKindChange: () => {},
    pageFilter: "",
    onPageFilterChange: () => {},
    handledFilter: "all",
    onHandledChange: () => {},
    search: "",
    onSearchChange: () => {},
    counts: {
      byDay: [
        { date: "2026-11-19", count: 2 },
        { date: "2026-11-20", count: 5 },
      ],
      byPage: [
        { page: "/daily", count: 4 },
        { page: "/", count: 3 },
      ],
    },
    rows: [
      ...routeFixtures["admin.feedback.list"].items,
      {
        id: 2,
        ownerId: "22222222-2222-4222-8222-222222222222",
        senderHandle: "Soggy Biscuit 17",
        senderLinked: false,
        kind: "bug",
        score: 2,
        body: "Canvas cleared when rotating phone.",
        page: "/daily",
        createdAt: "2026-11-19T14:20:00.000Z",
        handledAt: "2026-11-20T08:00:00.000Z",
        handledBy: "11111111-1111-4111-8111-111111111111",
      },
    ],
    onToggleHandled: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof FeedbackView>;

export const Populated: Story = {
  render: (args) => {
    const [range, setRange] = useState({ from: args.from, to: args.to });
    const [kind, setKind] = useState<FeedbackKind | "all">(args.kindFilter);
    const [handled, setHandled] = useState<FeedbackHandledFilter>(args.handledFilter);
    const [pageFilter, setPageFilter] = useState(args.pageFilter);
    const [search, setSearch] = useState(args.search);
    return (
      <FeedbackView
        {...args}
        from={range.from}
        to={range.to}
        onRangeChange={setRange}
        kindFilter={kind}
        onKindChange={setKind}
        pageFilter={pageFilter}
        onPageFilterChange={setPageFilter}
        handledFilter={handled}
        onHandledChange={setHandled}
        search={search}
        onSearchChange={setSearch}
      />
    );
  },
};

export const Empty: Story = {
  args: {
    rows: [],
    counts: { byDay: [], byPage: [] },
  },
};
