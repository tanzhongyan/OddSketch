import { logError } from "~/server/log";

const CACHE_MS = 60_000;

/** The items URL and bearer token of a Vercel Edge Config connection string, or null if it is not one. */
export function parseEdgeConfig(
  connection: string | undefined,
): { url: string; token: string } | null {
  if (!connection) return null;
  try {
    const parsed = new URL(connection);
    const token = parsed.searchParams.get("token");
    const id = parsed.pathname.replace(/^\/+|\/+$/g, "");
    if (!token || !id) return null;
    return { url: `${parsed.origin}/${id}/items`, token };
  } catch {
    return null;
  }
}

interface EdgeFlagCacheOptions {
  connection: string | undefined;
  fetcher?: typeof fetch;
  now?: () => number;
}

/**
 * Flag values from Vercel Edge Config for callers that cannot await. `read()` returns the last
 * good values at once (none before the first fetch finishes) and starts one background refresh
 * once they are 60 seconds old. A failed fetch keeps the old values; it never turns a flag on.
 * With no connection string it never fetches.
 */
export function createEdgeFlagCache({
  connection,
  fetcher = fetch,
  now = Date.now,
}: EdgeFlagCacheOptions) {
  const target = parseEdgeConfig(connection);
  let values: Record<string, unknown> = {};
  let fetchedAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | null = null;

  const refresh = async (): Promise<void> => {
    try {
      const response = await fetcher(target?.url ?? "", {
        headers: { authorization: `Bearer ${target?.token ?? ""}` },
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      });
      if (!response.ok) throw new Error(`edge config answered ${response.status}`);
      const body: unknown = await response.json();
      if (body && typeof body === "object" && !Array.isArray(body)) {
        values = body as Record<string, unknown>;
      }
    } catch (error) {
      logError({
        requestId: "flags",
        event: "flags.edge_config_unreadable",
        error: error instanceof Error ? error.message : "read error",
      });
    } finally {
      fetchedAt = now();
      inFlight = null;
    }
  };

  return {
    read(): Record<string, unknown> {
      if (target && !inFlight && now() - fetchedAt >= CACHE_MS) inFlight = refresh();
      return values;
    },
    /** Resolves when the refresh that `read()` started has finished. */
    async refreshing(): Promise<void> {
      await inFlight;
    },
  };
}
