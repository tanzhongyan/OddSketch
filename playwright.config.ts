import { defineConfig } from "@playwright/test";

const previewURL = process.env.PREVIEW_URL;
const LOCAL_PORT = 3100;
const baseURL = previewURL ?? `http://localhost:${LOCAL_PORT}`;
const ADMIN_SPECS = ["admin/**/*.spec.ts", "admin-gate.spec.ts"];
const LOCAL_ONLY_SPECS = [
  "board.spec.ts",
  "daily.spec.ts",
  "home.spec.ts",
  "power-ups.spec.ts",
  "rooms-layout.spec.ts",
  "rooms-power-up.spec.ts",
  "rooms.spec.ts",
  "shell.spec.ts",
  "shop-profile.spec.ts",
  "sponsor.spec.ts",
];
/** A running server on the real ports and local Supabase, such as `make dev`; Playwright starts none. */
const liveURL = process.env.LIVE_E2E_URL;
const LIVE_SPECS = ["auth-switch.spec.ts"];
/** Specs that need the real rooms Worker and Lobby, so they run only against PREVIEW_URL. */
const PREVIEW_ONLY_SPECS = ["rooms-leave.spec.ts"];
const bypass = process.env.PREVIEW_BYPASS;
const bypassHeader = process.env.BYPASS_HEADER_NAME ?? "x-vercel-protection-bypass";

/**
 * Preview and local E2E. Against a branch preview, PREVIEW_URL and
 * PREVIEW_BYPASS come from the preview-checks workflow; locally, start
 * make e2e. With no PREVIEW_URL, Playwright starts `next dev` on 3100 with the fixture ports
 * and the shop and sponsor flags on (the run on fakes), plus the mock rooms server on 8788
 * (8787 always means the real Worker). The admin specs skip unless local Supabase is running.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: previewURL ? undefined : "./e2e/global-setup.ts",
  fullyParallel: false,
  retries: 1,
  // The local dev server compiles each route on first hit; parallel workers time out on it.
  workers: previewURL ? undefined : 1,
  reporter: [["list"], ["html", { outputFolder: "preview-checks/playwright", open: "never" }]],
  webServer:
    previewURL || liveURL
      ? undefined
      : [
          {
            command: `bun x next dev -p ${LOCAL_PORT}`,
            url: `http://localhost:${LOCAL_PORT}/api/health`,
            reuseExistingServer: true,
            timeout: 180_000,
            env: {
              // "true", not "1": isEnvTrue reads the raw string when SKIP_ENV_VALIDATION is set.
              NEXT_PUBLIC_FIXTURE_PORTS: "true",
              FEATURE_FLAGS_OVERRIDE: '{"cosmetics_shop":true,"sponsor_page":true}',
              NEXT_PUBLIC_ROOMS_URL: "ws://localhost:8788",
            },
          },
          {
            command: "bun scripts/mock-room-server.ts",
            url: "http://localhost:8788/health",
            reuseExistingServer: true,
            timeout: 30_000,
          },
        ],
  projects: [
    {
      // These specs run on fakes. With local Supabase keys exported the browser would sign in as a
      // real anonymous user, and the mock rooms server treats that token as a guest (not linked),
      // which disables every power-up button. Keep the browser away from Supabase for them.
      name: "fakes",
      testIgnore: previewURL
        ? [...ADMIN_SPECS, ...LOCAL_ONLY_SPECS, ...LIVE_SPECS]
        : [...ADMIN_SPECS, ...LIVE_SPECS, ...PREVIEW_ONLY_SPECS],
      // Against a preview there is no local Supabase to avoid, and the proxy would cut the browser off.
      use: previewURL
        ? {}
        : {
            launchOptions: {
              args: [
                "--proxy-server=http://127.0.0.1:9",
                "--proxy-bypass-list=<-loopback>;localhost;*.localhost",
              ],
            },
          },
    },
    {
      // Each admin spec signs in, then loads several pages in four viewport and theme combinations
      // with axe on each. The slowest take 21 to 33 s on the dev server, so the 30 s default made
      // them flake.
      name: "admin",
      testMatch: previewURL ? ["admin-gate.spec.ts"] : ADMIN_SPECS,
      timeout: 90_000,
    },
    // The player switch needs the real ports and local Supabase, which the run on fakes turns off.
    ...(liveURL
      ? [{ name: "live", testMatch: LIVE_SPECS, timeout: 240_000, use: { baseURL: liveURL } }]
      : []),
  ],
  use: {
    baseURL,
    extraHTTPHeaders: bypass ? { [bypassHeader]: bypass } : undefined,
    trace: "retain-on-failure",
  },
});
