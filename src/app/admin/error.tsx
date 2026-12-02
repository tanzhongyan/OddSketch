"use client";

import { RouteError } from "~/shared/components/route-error";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="The console did not load" tone="draw" reset={reset} />;
}
