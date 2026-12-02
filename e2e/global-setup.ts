/**
 * Compiles the routes the specs visit before the first test. `next dev` builds each route on
 * first request (registered only when no PREVIEW_URL is set), which can exceed the 30 s page timeout; failures here are ignored and left to the specs.
 */
const WARM = [
  "/",
  "/daily",
  "/rooms",
  "/board",
  "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001",
  "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001/draw",
  "/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002/vote",
  "/shop",
  "/profile",
  "/sponsor",
  "/privacy",
  "/terms",
  "/refund",
  ...[
    "",
    "/audit",
    "/daily",
    "/daily/themes",
    "/feedback",
    "/flags",
    "/payments",
    "/requests",
    "/requests/new",
    "/requests/queue",
    "/revenue",
    "/rooms",
    "/shop",
    "/shop/new",
    "/shop/power-ups",
    "/staff",
    "/users",
  ].map((tail) => `/admin${tail}`),
  "/rooms/ZZZZ",
];

export default async function globalSetup(): Promise<void> {
  for (const path of WARM) {
    await fetch(`http://localhost:3100${path}`, { signal: AbortSignal.timeout(120_000) }).catch(
      () => undefined,
    );
  }
}
