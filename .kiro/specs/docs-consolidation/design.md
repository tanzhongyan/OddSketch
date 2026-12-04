# Design

## Source to destination map

| Source                                                                                                           | Destination       |
| ---------------------------------------------------------------------------------------------------------------- | ----------------- |
| `README.md` "How to play", `docs/product/brief.md`, `docs/product/hackathon-plan.md` (Kiroween part)             | `README.md`       |
| `ARCHITECTURE.md`, `docs/product/tech-stack.md`, `docs/decisions/*`                                              | `ARCHITECTURE.md` |
| `DEVELOPMENT.md`, `docs/README.md` (doc placement goes to CONTRIBUTING)                                          | `DEVELOPMENT.md`  |
| `docs/runbook.md`, `docs/recipes/{auth-providers,payments,observability-and-analytics,ai-metering-and-crons}.md` | `OPERATIONS.md`   |
| `docs/product/{game-design,experience,decisions,ui-brief}.md`, `docs/product/README.md`                          | `GAME_DESIGN.md`  |
| `docs/design/{DESIGN,cosmetics,motion-and-strata}.md`                                                            | `DESIGN.md`       |
| `.github/{CONTRIBUTING,SECURITY,CODE_OF_CONDUCT}.md`                                                             | root              |
| `docs/design/prototypes/**`, `docs/design/shots/**`, `docs/recipes/{waitlist,mobile-tokens}.md`                  | deleted           |

Rules: keep facts and drop process history (round logs, polish logs). Each root file opens with a 2-line "what's here" and a table of contents when over 150 lines. Plain active sentences.

## Reference sweep

`rg -n "docs/(product|design|decisions|recipes|runbook|README)"` across the repo (code comments, tests, specs, steering, AGENTS.md, Makefile, scripts, CODEOWNERS, .gitleaksignore) and repoint each hit. `scripts/repo-policy.mjs` docs check: read how it finds docs and update any fixed path list.

## Specs

Merge by moving files into the target folder as `requirements.md` and `design.md` sections ("## From <old-spec>"), plus one combined `tasks.md`. Delete the old folders. Update `scripts/ownership.test.ts` for any spec path it pins.

## README assets

Capture screenshots with `scripts/visual-capture.mjs` (or Playwright) from `make dev-all` with seeded data, then convert to WebP at 1280 px wide. UI judgement: dispatch with model opus.
