import type { NextRequest } from "next/server";
import { parseSharedDepth, SHARED_DEPTH_PARAM } from "~/features/daily-dig";
import { dailyResultImage, ogImageFor } from "~/shared/seo/og-template";

/** The share card for a Daily result link; without one valid depth it is the Daily card. */
export function GET(request: NextRequest) {
  const values = request.nextUrl.searchParams.getAll(SHARED_DEPTH_PARAM);
  const result = values.length === 1 ? parseSharedDepth(values[0]) : null;
  return result ? dailyResultImage(result) : ogImageFor("/daily");
}
