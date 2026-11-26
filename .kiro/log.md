# Kiro Log

A running log of Kiro moments for the Kiroween write-up and blog: prompts that worked, hooks that fired, steering that changed an answer, and surprises. Add an entry when it happens, newest last.

Entry format: `- YYYY-MM-DD HH:MM surface: what happened and what it changed`, where surface is IDE, CLI or Crew.

## Entries

- 2026-11-26 17:03 Crew: A Kiro Crew worker made `.kiro/` legal in the repo policy and exempted Kiro specs from the docs check (PR #2, merged). It then added the five steering files under `.kiro/steering/` and the `AGENTS.md` exception for them. The Crew sandbox blocked the approved direct push to `main`, so the worker pushed a branch and opened a PR instead. That PR is why the policy change has a review trail.
