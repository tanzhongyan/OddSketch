import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    css: false,
    exclude: ["e2e/**", "node_modules/**", ".next/**", ".worktrees/**", "workers/**"],
    coverage: {
      provider: "v8",
      include: ["src/**", "packages/**/*.ts"],
      exclude: ["**/*.test.*", "**/*.d.ts"],
      thresholds: { lines: 47, branches: 41, functions: 31, statements: 48 },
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
          // Unit tests never connect; this only satisfies env validation when no DATABASE_URL is exported.
          env: { DATABASE_URL: "postgresql://postgres:password@localhost:5432/unit_test_unused" },
          include: ["**/*.test.ts", "**/*.test.tsx"],
          exclude: [
            "**/*.db.test.*",
            "e2e/**",
            "node_modules/**",
            ".next/**",
            ".worktrees/**",
            "workers/**",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["**/*.db.test.ts", "**/*.db.test.tsx"],
          // One shared Postgres: seed and unseed tests assert global counts, so files run one at a time.
          fileParallelism: false,
          exclude: ["e2e/**", "node_modules/**", ".next/**", ".worktrees/**", "workers/**"],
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
