import { cosmeticIdSchema, WORKER_SECRET_HEADER } from "@repo/shared/contract";

/** The app route that answers a joining player's looks; mirrors src/app/api/internal/rooms/looks. */
export const ROOM_LOOKS_PATH = "/api/internal/rooms/looks";

/** A joining player's looks waits at most this long; past it the join uses the room defaults. */
const LOOKS_TIMEOUT_MS = 1500;

export interface Looks {
  character?: string;
  pen?: string;
}

function idOf(body: unknown, key: keyof Looks): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const parsed = cosmeticIdSchema.safeParse((body as Record<string, unknown>)[key]);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The user's equipped character and pen from the app, read with the Worker secret. Any failure
 * (bad status, bad JSON, timeout, network) gives an empty object, so a join never fails on looks.
 */
export async function fetchLooks(
  userId: string,
  env: Pick<Env, "APP_URL" | "WORKER_SECRET">,
): Promise<Looks> {
  try {
    const url = `${env.APP_URL.replace(/\/$/, "")}${ROOM_LOOKS_PATH}?user=${encodeURIComponent(userId)}`;
    const response = await fetch(url, {
      headers: { [WORKER_SECRET_HEADER]: env.WORKER_SECRET },
      signal: AbortSignal.timeout(LOOKS_TIMEOUT_MS),
    });
    if (!response.ok) return {};
    const body: unknown = await response.json().catch(() => null);
    const character = idOf(body, "character");
    const pen = idOf(body, "pen");
    return { ...(character ? { character } : {}), ...(pen ? { pen } : {}) };
  } catch {
    return {};
  }
}
