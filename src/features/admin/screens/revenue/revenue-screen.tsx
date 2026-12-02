"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTRPC } from "~/trpc/react";
import { defaultDateRange, extractErrorInfo, utcToday, validateDateRange } from "../../lib/format";
import { RevenueView } from "./revenue-view";

/** Connected Revenue screen backed by `admin.analytics.revenue`. */
export function RevenueScreen() {
  const trpc = useTRPC();
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const rangeValid = validateDateRange(range.from, range.to) === null;

  const query = useQuery(
    trpc.admin.analytics.revenue.queryOptions(range, {
      enabled: rangeValid,
      retry: false,
    }),
  );

  return (
    <RevenueView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={setRange}
      rows={query.data ?? []}
      loading={query.isLoading}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
    />
  );
}
