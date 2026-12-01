import path from "node:path";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          WORKER_SECRET: "test-worker-secret",
          POWERUP_PROOF_SECRET: "fixture-proof-secret-not-for-production",
          SUPABASE_JWT_SECRET: "test-jwt-secret-at-least-32-characters-long",
          APP_URL: "http://app.test",
        },
      },
    }),
  ],
  resolve: {
    alias: { "@repo/shared": path.resolve(import.meta.dirname, "../packages/shared") },
  },
});
