import { matchResultBodySchema } from "@repo/shared/contract";
import { recordMatchResult } from "~/features/ghost-rooms/server";
import { parseJsonBody } from "~/server/api/parse";
import { db } from "~/server/db";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { workerAuthorized } from "~/server/worker-auth";

/** Server-only route the Room Durable Object posts match results to at match end. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request.headers);
  if (!workerAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await parseJsonBody(request, matchResultBodySchema);
  if (body instanceof Response) return body;
  try {
    const result = await recordMatchResult(db, body);
    logRequest({
      requestId,
      event: "rooms.match_result",
      matchId: body.matchId,
      recorded: result.recorded,
      creditedCount: result.credited.length,
    });
    return Response.json(result);
  } catch (error) {
    logError({
      requestId,
      event: "rooms.match_result",
      error: error instanceof Error ? error.message : "match result failed",
    });
    return Response.json({ error: "Match result failed", requestId }, { status: 500 });
  }
}
