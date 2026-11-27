# Dependency ledger

Every direct dependency in `package.json` has one row. Add the row in the same pull request that adds the dependency. `make policy` fails when a manifest entry has no row, or a row has no manifest entry. The policy for adding dependencies is in [ADR 0003](decisions/0003-frontend-dependency-policy.md).

## Runtime dependencies

| Dependency                   | Purpose                                                     | Why the default was not enough                                                                                    | Replaced                                   |
| ---------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `next`                       | App Router framework, bundler and server                    | A React app needs routing, server rendering and a build pipeline; hand-rolling them costs more than the framework | Nothing; the base of the template          |
| `react`                      | UI rendering                                                | Required by Next.js                                                                                               | Nothing                                    |
| `react-dom`                  | DOM renderer for React                                      | Required by Next.js                                                                                               | Nothing                                    |
| `@trpc/server`               | Typed API procedures and routers                            | `fetch` plus hand-written route handlers loses the shared input and output types                                  | Hand-written route handlers                |
| `@trpc/client`               | Typed client and links for tRPC                             | The server package has no client transport                                                                        | `fetch` calls                              |
| `@trpc/tanstack-react-query` | TanStack Query options proxy and RSC helpers for tRPC       | Binds tRPC procedures natively to TanStack Query without legacy wrappers                                          | Custom hooks around `fetch`                |
| `@tanstack/react-query`      | Server-state cache, retries, invalidation                   | `useEffect` plus `useState` has no cache, dedupe or invalidation                                                  | `useEffect` data loading                   |
| `superjson`                  | Serializes `Date`, `Map` and `Set` across the tRPC boundary | JSON drops those types, so `createdAt` would arrive as a string                                                   | Plain JSON transport                       |
| `drizzle-orm`                | Typed SQL queries and schema                                | Raw SQL strings lose column types and migrations drift from code                                                  | Raw `postgres` queries                     |
| `postgres`                   | PostgreSQL driver used by Drizzle                           | Drizzle needs a driver; this one has no native build step                                                         | Nothing                                    |
| `zod`                        | Input validation at the tRPC and environment boundaries     | TypeScript types vanish at runtime, so request bodies need a runtime check                                        | Hand-written guards                        |
| `@t3-oss/env-nextjs`         | Validates environment variables at build and start          | `process.env` is untyped and fails late                                                                           | Direct `process.env` reads                 |
| `server-only`                | Fails the build when server code enters a client bundle     | A review rule cannot stop an accidental client import                                                             | Nothing                                    |
| `@base-ui/react`             | Unstyled accessible primitives behind shadcn components     | Focus handling, ARIA and keyboard behaviour are error-prone to rewrite                                            | Hand-built widgets                         |
| `class-variance-authority`   | Variant classes for shadcn components                       | Template-string class switches do not compose                                                                     | Conditional class strings                  |
| `clsx`                       | Conditional class names                                     | Needed by `cn`                                                                                                    | String concatenation                       |
| `tailwind-merge`             | Resolves conflicting Tailwind classes in `cn`               | `clsx` alone keeps both `px-2` and `px-4`                                                                         | Nothing                                    |
| `lucide-react`               | The one icon set                                            | Inline SVG copies drift in size and stroke                                                                        | Inline SVG                                 |
| `tw-animate-css`             | Animation utilities that shadcn components expect           | Tailwind has no enter and exit animation classes                                                                  | Nothing                                    |
| `next-themes`                | Class-based theme provider with system detection            | A hand-rolled toggle flashes the wrong theme and fights hydration                                                 | Hand-rolled theme state                    |
| `posthog-node`               | Server-side analytics capture for the taxonomy              | Client capture is blocked by ad blockers, dropping money and signup events                                        | `fetch` to PostHog                         |
| `sonner`                     | Toast notifications through the shadcn Toaster              | The template needs one toast system; ad-hoc alerts do not stack or dismiss                                        | `alert()` calls                            |
| `@supabase/supabase-js`      | Supabase Auth (anonymous sign-in, linking) and Realtime     | Realtime channels, presence and the auth session protocol are not reproducible with `fetch` and `WebSocket`       | Nothing; Supabase is new (S15)             |
| `stripe`                     | Stripe API client and webhook signature verification        | Hand-written requests had no retries, typed responses or maintained signature checks                              | Hand-written `fetch` client and HMAC check |

## Development dependencies

| Dependency             | Purpose                                                     | Why the default was not enough                                               | Replaced               |
| ---------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------- |
| `typescript`           | Typecheck (Gate 1)                                          | Needed for strict types                                                      | Nothing                |
| `@types/node`          | Node.js types                                               | Config files and tests use Node APIs                                         | Nothing                |
| `@types/react`         | React types                                                 | React ships no types                                                         | Nothing                |
| `@types/react-dom`     | React DOM types                                             | React DOM ships no types                                                     | Nothing                |
| `@biomejs/biome`       | Format and lint (Gate 2)                                    | One tool replaces a formatter plus a linter                                  | ESLint and Prettier    |
| `vitest`               | Test runner (Gate 3)                                        | `bun test` lacks the Vite transform and alias handling the app uses          | Nothing                |
| `@vitest/coverage-v8`  | Coverage floor for `make test`                              | Vitest has no built-in coverage provider                                     | Nothing                |
| `knip`                 | Dead code detection (Gate 4)                                | `tsc` does not report unused files or exports                                | Nothing                |
| `fallow`               | Duplicate code detection (Gate 5)                           | No built-in clone detector                                                   | Nothing                |
| `@ast-grep/cli`        | Anti-slop and import boundary rules (Gate 6)                | Biome cannot express path-scoped import rules                                | Nothing                |
| `lefthook`             | Git hooks that call `make` targets                          | Plain `.git/hooks` files are not versioned                                   | Nothing                |
| `markdownlint-cli2`    | Markdown lint, run by `make lint`                           | Broken headings and lists reach readers unnoticed                            | Nothing                |
| `drizzle-kit`          | Generates and applies migrations                            | Drizzle ORM has no migration runner                                          | Hand-written SQL files |
| `shadcn`               | CLI that adds UI primitives into `src/shared/components/ui` | Copying component source by hand drifts from upstream                        | Nothing                |
| `tailwindcss`          | Utility CSS                                                 | Part of the styling stack                                                    | Nothing                |
| `@tailwindcss/postcss` | Tailwind plugin for PostCSS                                 | Next.js builds CSS through PostCSS                                           | Nothing                |
| `postcss`              | CSS pipeline used by Next.js                                | Required by the Tailwind plugin                                              | Nothing                |
| `storybook`            | Component workshop and the UI review surface                | Owner review needs rendered states, not code reading                         | Nothing                |
| `@storybook/nextjs`    | Storybook framework preset for Next.js                      | The core has no Next.js bundler integration                                  | Nothing                |
| `@storybook/react`     | Story types and decorators                                  | Stories import `Meta` and `StoryObj` from here                               | Nothing                |
| `@playwright/test`     | E2E smoke, nav crawler and browser automation               | Unit tests never load a page; console errors need a real browser             | Nothing                |
| `@axe-core/playwright` | axe accessibility checks inside Playwright                  | Manual a11y review misses rule violations                                    | Nothing                |
| `lighthouse`           | Performance and accessibility budgets on previews           | Playwright cannot score Core Web Vitals                                      | Nothing                |
| `fast-check`           | Property-based tests for the T10 points ledger              | Vitest has no generators or shrinking, so edge cases need hand-picked inputs | Nothing                |

## Overrides

`package.json` pins `esbuild` and `katex` through `overrides` because `drizzle-kit` and `markdownlint-cli2` pull in releases with open advisories. It pins `re2js` (via `markdownlint-cli2`) and `webpack-dev-middleware` (via Storybook's webpack builder) for the same reason. Remove an override when the parent package ships a fixed release.
