import { powerUpVoidBodySchema } from "@repo/shared/contract";
import { voidPowerUpUse } from "~/features/power-ups/server";
import { parseJsonBody } from "~/server/api/parse";
import { db } from "~/server/db";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { workerAuthorized } from "~/server/worker-auth";

/** The Room object reports a rejected proof here; the use is voided and refunded once. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request.headers);
  if (!workerAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await parseJsonBody(request, powerUpVoidBodySchema);
  if (body instanceof Response) return body;
  try {
    const result = await voidPowerUpUse(db, body);
    logRequest({
      requestId,
      event: "powerups.void",
      reason: body.reason,
      refunded: result.refunded,
    });
    return Response.json(result);
  } catch (error) {
    logError({
      requestId,
      event: "powerups.void",
      error: error instanceof Error ? error.message : "void failed",
    });
    return Response.json({ error: "Void failed", requestId }, { status: 500 });
  }
}
