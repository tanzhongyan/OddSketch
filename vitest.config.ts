import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    css: false,
    exclude: ["e2e/**", "node_modules/**", ".next/**", ".worktrees/**", ".claude/**", "workers/**"],
    coverage: {
      provider: "v8",
      include: ["src/**", "packages/**/*.ts"],
      exclude: ["**/*.test.*", "**/*.d.ts", "**/.DS_Store"],
      thresholds: { lines: 62, branches: 58, functions: 51, statements: 62 },
    },
    env: {
      ADMIN_SESSION_SECRET: "test-admin-session-secret-0123456789",
      CRON_SECRET: "test-cron-secret",
      FEATURE_FLAGS_OVERRIDE: '{"cosmetics_shop":true,"sponsor_page":true}',
      POWERUP_PROOF_SECRET: "test-powerup-proof-secret-0123456789",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
      WORKER_SECRET: "test-worker-secret-0123456789abcdef",
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          setupFiles: ["scripts/test-next-cache.ts"],
          testTimeout: 15_000,
          include: ["**/*.test.ts", "**/*.test.tsx"],
          exclude: [
            "**/*.db.test.*",
            "e2e/**",
            "node_modules/**",
            ".next/**",
            ".worktrees/**",
            ".claude/**",
            "workers/**",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          testTimeout: 15_000,
          include: ["**/*.db.test.ts", "**/*.db.test.tsx"],
          // Every file gets its own database cloned from a migrated template, so files run in parallel.
          globalSetup: ["scripts/test-db-global.ts"],
          setupFiles: ["scripts/test-next-cache.ts", "scripts/test-db-setup.ts"],
          exclude: [
            "e2e/**",
            "node_modules/**",
            ".next/**",
            ".worktrees/**",
            ".claude/**",
            "workers/**",
          ],
        },
      },
    ],
  },
  resolve: {
    alias: {
      "~": path.resolve(import.meta.dirname, "./src"),
      "@repo/shared": path.resolve(import.meta.dirname, "./packages/shared"),
    },
  },
});
