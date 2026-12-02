"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTRPC } from "~/trpc/react";
import { defaultDateRange, extractErrorInfo, utcToday, validateDateRange } from "../../lib/format";
import { OverviewView } from "./overview-view";

/** Connected Overview screen reading `admin.analytics.{overview,topLabels,ads}`. */
export function OverviewScreen() {
  const trpc = useTRPC();
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const [labelDate, setLabelDate] = useState(today);
  const [labelRound, setLabelRound] = useState(1);

  const rangeValid = validateDateRange(range.from, range.to) === null;
  const labelDateValid = /^\d{4}-\d{2}-\d{2}$/.test(labelDate);

  const overviewQuery = useQuery(
    trpc.admin.analytics.overview.queryOptions(range, {
      enabled: rangeValid,
      retry: false,
    }),
  );

  const topLabelsQuery = useQuery(
    trpc.admin.analytics.topLabels.queryOptions(
      { date: labelDate, round: labelRound },
      { enabled: labelDateValid, retry: false },
    ),
  );

  const adsQuery = useQuery(
    trpc.admin.analytics.ads.queryOptions(range, {
      enabled: rangeValid,
      retry: false,
    }),
  );

  return (
    <OverviewView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={setRange}
      days={overviewQuery.data ?? []}
      daysLoading={overviewQuery.isLoading}
      daysError={overviewQuery.error ? extractErrorInfo(overviewQuery.error) : null}
      onRetryDays={() => void overviewQuery.refetch()}
      labelDate={labelDate}
      labelRound={labelRound}
      onLabelDateChange={setLabelDate}
      onLabelRoundChange={setLabelRound}
      topLabels={topLabelsQuery.data ?? []}
      topLabelsLoading={topLabelsQuery.isLoading}
      topLabelsError={topLabelsQuery.error ? extractErrorInfo(topLabelsQuery.error) : null}
      onRetryTopLabels={() => void topLabelsQuery.refetch()}
      ads={adsQuery.data ?? []}
      adsLoading={adsQuery.isLoading}
      adsError={adsQuery.error ? extractErrorInfo(adsQuery.error) : null}
      onRetryAds={() => void adsQuery.refetch()}
    />
  );
}
