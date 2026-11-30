# Requirements Document

## Introduction

This spec removes template leftovers and deploy files the product does not use, and splits the docs by audience. Production is Vercel (app), hosted Supabase (Auth and Postgres only) and Cloudflare Workers with Durable Objects (rooms). There is no Docker production stack and no VPS.

Owner: Backend_Owner for files and workflows, Frontend_Owner for README wording. Written as docs only; no file changes happen until agents build from this spec.

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (rooms run on Cloudflare), [fe-be-contract](../fe-be-contract/requirements.md) (CODEOWNERS and ticket flow).

## Glossary

- **Dev_Compose**: The single `compose.yaml` that starts the local test PostgreSQL named OddSketch.
- **Repo_Policy**: The check run by `make policy`, configured in `scripts/repo-policy.json`.
- **Backend_Owner**: Weishen (`@weishenl`).
- **Frontend_Owner**: Zhong Yan (`@tanzhongyan`).

## Requirements

### Requirement 1: One dev-only compose file

**User Story:** As a developer, I want one compose file for local work, so that nobody mistakes a Docker stack for production.

#### Acceptance Criteria

1. THE Dev_Compose SHALL define only the local PostgreSQL service and no application service.
2. THE Dev_Compose SHALL carry a header comment stating that production runs on Vercel, hosted Supabase and Cloudflare Workers with Durable Objects.
3. WHEN this spec is implemented, THE repository SHALL contain no `docker-compose.prod.yml`.
4. WHEN `docker-compose.prod.yml` is removed, THE Repo_Policy SHALL drop its entry from the `postgres` version sources in `scripts/repo-policy.json`.
5. WHEN `docker-compose.prod.yml` is removed, THE `RUNBOOK.md` SHALL drop its "Docker exit" deploy line and the `docker compose logs` references.

### Requirement 2: Deploy and template files by necessity

**User Story:** As a maintainer, I want only the files the product needs, so that agents do not read or maintain dead files.

#### Acceptance Criteria

1. THE repository SHALL remove the files marked Remove in the table below and update every reference to them.
2. THE repository SHALL keep the files marked Keep in the table below.
3. WHEN `Dockerfile` is removed, THE `next.config.js` SHALL drop `output: "standalone"` if no other consumer of the standalone build exists, checked with a repository search before the edit.
4. WHEN a workflow file is removed, THE `.github/rulesets/main.json` SHALL list no required check that the removed workflow produced.
5. WHEN the removals are done, THE `make check` gate SHALL pass.

| File                                                                                      | Decision | Reason                                                                                                     |
| ----------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `docker-compose.prod.yml`                                                                 | Remove   | No Docker production; Dev_Compose is the only compose file                                                 |
| `Dockerfile`, `.dockerignore`                                                             | Remove   | Vercel builds the app                                                                                      |
| `compose.yaml`                                                                            | Keep     | Local test database                                                                                        |
| `vercel.json`                                                                             | Keep     | Sets the `sin1` region                                                                                     |
| `.github/workflows/ci.yml`, `codeql.yml`, `dast.yml`, `preview-checks.yml`, `migrate.yml` | Keep     | Verification and migration on merge                                                                        |
| `.github/workflows/init.yml`, `self-test.yml`                                             | Remove   | Template bootstrap and template self-test, not product work                                                |
| `.github/workflows/backup.yml`                                                            | Remove   | Targets an S3 bucket from the template; hosted Supabase provides database backups                          |
| `scripts/restore-drill.mjs` and its Make target                                           | Remove   | Pairs with the S3 backup workflow                                                                          |
| `.claude/`, `.gemini/` settings                                                           | Keep     | Agent settings read by the team's tools                                                                    |
| `docs/recipes/`                                                                           | Keep     | Opt-in recipes named by the steering files                                                                 |
| `supabase/smoke/realtime-smoke.mjs`, `make smoke-realtime`                                | Remove   | Rooms run on Cloudflare (see room-realtime-do)                                                             |
| `supabase/migrations/20261126094711_ghost_room_realtime_channels.sql`                     | Keep     | Applied migrations never change; a later migration drops its policies (see room-realtime-do Requirement 7) |

### Requirement 3: README and DEVELOPMENT.md

**User Story:** As a visitor, I want a short product README, so that I understand OddSketch in under a minute; as a developer, I want commands in one place.

#### Acceptance Criteria

1. THE `README.md` SHALL contain, in this order: the product pitch, the three pillars, image placeholders, a link to the live demo, the stack in one table, and links to `DEVELOPMENT.md`, `CONTRIBUTING.md` and `docs/`.
2. THE `README.md` SHALL hold three image placeholders (daily result, room match, billboard) as Markdown images with alt text and a path under `docs/images/`, each marked `TODO(screenshot)`.
3. THE `README.md` SHALL be product-only and contain no setup steps, no `make` table and no environment table.
4. THE `DEVELOPMENT.md` SHALL contain prerequisites, setup, the `make` command table, the environment variable table, troubleshooting, the database and migration workflow, the Worker local workflow, and pointers to `ARCHITECTURE.md`.
5. THE `DEVELOPMENT.md` SHALL link to `AGENTS.md` for repo rules and restate none of them.
6. THE Repo_Policy SHALL read environment documentation from `DEVELOPMENT.md` once `envDocumentedIn` in `scripts/repo-policy.json` names it.
7. WHEN content moves, THE content SHALL appear in exactly one destination and the source SHALL link to it.
8. WHEN `AGENTS.md`, `ARCHITECTURE.md` or `RUNBOOK.md` link to `README.md` for commands or variables, THE link SHALL point to `DEVELOPMENT.md`.

### Requirement 4: CONTRIBUTING.md

**User Story:** As a contributor, I want the change process in one file, so that I know how to propose and land a change.

#### Acceptance Criteria

1. THE `.github/CONTRIBUTING.md` SHALL describe how to propose a change: open an issue or a spec, branch naming `fe/<topic>` and `be/<topic>`, pull request flow, review expectations and the definition of done.
2. THE `.github/CONTRIBUTING.md` SHALL link to `DEVELOPMENT.md` for setup and commands and hold none of them.
3. THE `.github/CONTRIBUTING.md` SHALL link to a code-of-conduct file or state that the repository adopts the Contributor Covenant by reference.
4. THE `.github/CONTRIBUTING.md` SHALL describe how to propose a change to a settled decision: add a row to `docs/product/decisions.md` and tag the owners.

### Requirement 5: Dependency rationale without a ledger

**User Story:** As a maintainer, I want dependency tracking that costs little to keep, so that the rule stays honest.

#### Acceptance Criteria

1. THE repository SHALL contain no `docs/dependencies.md`.
2. THE `scripts/repo-policy.json` SHALL hold no `dependencies` block, and the Repo_Policy script and `make policy` SHALL run no ledger check and refer to no ledger file.
3. THE `AGENTS.md` bullet on dependencies SHALL say that a new direct dependency is justified in the pull request description, with standing exceptions recorded in `docs/decisions/0003-frontend-dependency-policy.md`.
4. THE `docs/decisions/0003-frontend-dependency-policy.md` text SHALL cite the pull request description and ADR 0003 as the home of dependency rationale.
5. THE pull request template SHALL carry a checklist line "new direct dependency: reason recorded".
6. THE `knip` check SHALL fail on unused packages, and Renovate SHALL raise updates for outdated ones.
7. WHEN this spec is implemented, no Markdown file in the repository SHALL link to `docs/dependencies.md` or tell contributors to log a dependency there.

## Open questions

1. Is `backup.yml` dropped given hosted Supabase backups? Recommended default: yes, dropped; revisit if the free tier has no point-in-time restore.
2. Does the repository need a separate `CODE_OF_CONDUCT.md`? Recommended default: no, reference the Contributor Covenant from `CONTRIBUTING.md`.
