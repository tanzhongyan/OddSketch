"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import {
  defaultDateRange,
  extractErrorInfo,
  shiftUtcDate,
  utcToday,
  validateDateRange,
} from "../../lib/format";
import { DailyScheduleView } from "./daily-schedule-view";
import { ThemesView } from "./themes-view";

/** Connected Daily Schedule screen (30 days back to 90 days ahead). */
export function DailyScheduleScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const today = utcToday();
  const from = shiftUtcDate(today, -30);
  const to = shiftUtcDate(today, 90);
  const [selectedDate, setSelectedDate] = useState<string | null>(today);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const scheduleQuery = useQuery(
    trpc.admin.daily.schedule.queryOptions({ from, to }, { retry: false }),
  );

  const overrideMutation = useMutation(
    trpc.admin.daily.override.mutationOptions({
      onSuccess: (day) => {
        setMutationError(null);
        showAuditToast({
          title: `Saved override for ${day.date}`,
          description: "The 7 themes were updated.",
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.daily.schedule.queryKey({ from, to }),
        });
      },
      onError: (err) => {
        setMutationError(extractErrorInfo(err).message);
      },
    }),
  );

  const clearMutation = useMutation(
    trpc.admin.daily.clearOverride.mutationOptions({
      onSuccess: (day) => {
        setMutationError(null);
        showAuditToast({
          title: `Cleared override for ${day.date}`,
          description: "Rotation themes restored.",
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.daily.schedule.queryKey({ from, to }),
        });
      },
      onError: (err) => {
        setMutationError(extractErrorInfo(err).message);
      },
    }),
  );

  return (
    <DailyScheduleView
      days={scheduleQuery.data ?? []}
      loading={scheduleQuery.isLoading}
      error={scheduleQuery.error ? extractErrorInfo(scheduleQuery.error) : null}
      onRetry={() => void scheduleQuery.refetch()}
      selectedDate={selectedDate}
      onSelectDate={(date) => {
        setSelectedDate(date);
        setMutationError(null);
      }}
      saving={overrideMutation.isPending}
      clearing={clearMutation.isPending}
      mutationError={mutationError}
      onSaveOverride={async (date, themeIds) => {
        try {
          await overrideMutation.mutateAsync({ date, themeIds });
          return true;
        } catch {
          return false;
        }
      }}
      onClearOverride={async (date) => {
        try {
          await clearMutation.mutateAsync({ date });
          return true;
        } catch {
          return false;
        }
      }}
    />
  );
}

/** Connected Themes & Fail Rates screen backed by `admin.themeFailRates`. */
export function ThemesScreen() {
  const trpc = useTRPC();
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const valid = validateDateRange(range.from, range.to) === null;

  const query = useQuery(
    trpc.admin.themeFailRates.queryOptions(range, { enabled: valid, retry: false }),
  );

  return (
    <ThemesView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={setRange}
      rates={query.data ?? []}
      loading={query.isLoading}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
    />
  );
}
