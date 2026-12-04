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

const FIRST_READ_WAIT_MS = 500;
const RETRY_MS = 5_000;
const FETCH_TIMEOUT_MS = 2_000;

/**
 * Flag values from Vercel Edge Config. The first `read()` on a cold instance waits up to 500 ms
 * for the fetch; after that it returns the last good values at once and refreshes in the
 * background every 60 seconds. A failed fetch retries after 5 seconds and keeps the last good
 * values, or none (`{}`) when nothing was ever loaded, so the env override and flag defaults apply.
 * With no connection string it never fetches.
 */
export function createEdgeFlagCache({
  connection,
  fetcher = fetch,
  now = Date.now,
}: EdgeFlagCacheOptions) {
  const target = parseEdgeConfig(connection);
  let values: Record<string, unknown> | null = null;
  let nextFetchAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | null = null;

  const refresh = async (): Promise<void> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetcher(target?.url ?? "", {
        headers: { authorization: `Bearer ${target?.token ?? ""}` },
        // A "no-store" fetch would make every page that reads flags dynamic; the data cache
        // keeps static pages static and matches this module's own 60-second refresh.
        next: { revalidate: CACHE_MS / 1000 },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`edge config answered ${response.status}`);
      const body: unknown = await response.json();
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new Error("edge config body is not an object");
      }
      values = body as Record<string, unknown>;
      nextFetchAt = now() + CACHE_MS;
    } catch (error) {
      nextFetchAt = now() + RETRY_MS;
      logError({
        requestId: "flags",
        event: "flags.edge_config_unreadable",
        error: error instanceof Error ? error.message : "read error",
      });
    } finally {
      clearTimeout(timer);
      inFlight = null;
    }
  };

  return {
    async read(): Promise<Record<string, unknown>> {
      if (target && !inFlight && now() >= nextFetchAt) inFlight = refresh();
      if (values === null && inFlight) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const wait = new Promise<void>((resolve) => {
          timer = setTimeout(resolve, FIRST_READ_WAIT_MS);
        });
        await Promise.race([inFlight, wait]);
        clearTimeout(timer);
      }
      return values ?? {};
    },
    /** Resolves when the refresh that `read()` started has finished. */
    async refreshing(): Promise<void> {
      await inFlight;
    },
  };
}
