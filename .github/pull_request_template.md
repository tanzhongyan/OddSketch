# Pull request

## What and why

<!-- One or two sentences. What changes, and why now? -->

## Linked issue

<!-- Closes #123, or "none" -->

## How it was verified

<!-- Paste the quiet output of `make check`, or `make verify` if you cannot run the database. -->

## Risk and rollback

<!-- What could break? How do you undo this change? -->

## Checklist

- [ ] Tests cover the new behaviour at the entry point (tRPC procedure or route).
- [ ] Coverage: >=90% of changed lines, or a one-line justified exception.
- [ ] Docs are updated in this pull request (`ARCHITECTURE.md`, README, ADR).
- [ ] Any new dependency is explained in the description.
- [ ] Any new top-level directory is in `layout.allow` in `scripts/repo-policy.json`.
- [ ] Cosmetics, animations or sound effects: the description links the `docs/design/DESIGN.md` section they follow.
