"use client";

import { RouteError } from "~/shared/components/route-error";

export default function BoardError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Doodle Requests did not load" tone="draw" reset={reset} />;
}
