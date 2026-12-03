import { userIdSchema } from "@repo/shared/contract";
import { CATALOGUE_SEED } from "~/features/cosmetics";
import { equippedOf } from "~/features/cosmetics/server";
import { db } from "~/server/db";
import { workerAuthorized } from "~/server/worker-auth";

const isKnown = (id: string, kind: "character" | "pen") =>
  CATALOGUE_SEED.some((c) => c.id === id && c.kind === kind);

/**
 * Server-only route the Room Durable Object reads a joining player's equipped character and pen
 * from. An id missing from the catalogue comes back null, so the room keeps its default.
 */
export async function GET(request: Request) {
  if (!workerAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = userIdSchema.safeParse(new URL(request.url).searchParams.get("user"));
  if (!user.success) return Response.json({ error: "bad_user" }, { status: 400 });
  const equipped = await equippedOf(db, user.data);
  return Response.json({
    character: isKnown(equipped.character, "character") ? equipped.character : null,
    pen: isKnown(equipped.pen, "pen") ? equipped.pen : null,
  });
}
