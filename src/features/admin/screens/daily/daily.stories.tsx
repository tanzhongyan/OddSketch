import { type ScheduleDay, THEMES } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { DailyScheduleView } from "./daily-schedule-view";
import { ThemesView } from "./themes-view";

const first7 = THEMES.slice(0, 7).map((t) => t.id);
const alt7 = THEMES.slice(7, 14).map((t) => t.id);

const sampleDays: ScheduleDay[] = [
  {
    date: "2026-11-19",
    themeIds: first7,
    source: "rotation",
    played: true,
  },
  {
    date: "2026-11-20",
    themeIds: first7,
    source: "rotation",
    played: true,
  },
  {
    date: "2026-11-21",
    themeIds: alt7,
    source: "override",
    played: false,
    override: {
      by: "11111111-1111-4111-8111-111111111111",
      at: "2026-11-19T08:00:00.000Z",
    },
  },
  {
    date: "2026-11-22",
    themeIds: first7,
    source: "rotation",
    played: false,
  },
];

const meta: Meta = {
  title: "Admin/DailyAndThemes",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const ScheduleOverrideDay: StoryObj = {
  render: () => {
    const [selectedDate, setSelectedDate] = useState("2026-11-21");
    return (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/daily"
      >
        <DailyScheduleView
          days={sampleDays}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onSaveOverride={() => {}}
          onClearOverride={() => {}}
        />
      </AdminShell>
    );
  },
};

export const SchedulePlayedReadOnly: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-1"
      handle="Moody Teapot 4821"
      adminRole="staff"
      currentPath="/admin/daily"
    >
      <DailyScheduleView
        days={sampleDays}
        selectedDate="2026-11-20"
        onSelectDate={() => {}}
        onSaveOverride={() => {}}
        onClearOverride={() => {}}
      />
    </AdminShell>
  ),
};

export const ThemesTable: StoryObj = {
  render: () => {
    const [range, setRange] = useState({ from: "2026-10-22", to: "2026-11-20" });
    return (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/daily/themes"
      >
        <ThemesView
          from={range.from}
          to={range.to}
          today="2026-11-20"
          onRangeChange={setRange}
          rates={[
            {
              themeId: THEMES[0]?.id ?? "spk-storm",
              rounds: 240,
              failRounds: 43,
              failRate: 0.179,
              timeoutShare: 0.05,
              classes: [
                { label: "moon", confirmed: 110 },
                { label: "star", confirmed: 65 },
              ],
            },
            {
              themeId: THEMES[1]?.id ?? "spk-witch",
              rounds: 12,
              failRounds: 4,
              failRate: 0.333,
              timeoutShare: 0.08,
              classes: [{ label: "broom", confirmed: 6 }],
            },
          ]}
        />
      </AdminShell>
    );
  },
};
