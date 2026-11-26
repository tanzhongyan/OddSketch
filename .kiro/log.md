# Kiro Log

A running log of Kiro moments for the Kiroween write-up and blog: prompts that worked, hooks that fired, steering that changed an answer, and surprises. Add an entry when it happens, newest last.

Entry format: `- YYYY-MM-DD HH:MM surface: what happened and what it changed`, where surface is IDE, CLI or Crew.

## Entries

- 2026-11-26 17:03 Crew: A Kiro Crew worker made `.kiro/` legal in the repo policy and exempted Kiro specs from the docs check (PR #2, merged). It then added the five steering files under `.kiro/steering/` and the `AGENTS.md` exception for them. The Crew sandbox blocked the approved direct push to `main`, so the worker pushed a branch and opened a PR instead. That PR is why the policy change has a review trail.
- 2026-11-26 17:15 Crew: A Kiro Crew worker stood up a local Supabase with the Supabase CLI (`supabase init`, then `supabase start` in Docker), with anonymous sign-in turned on in `supabase/config.toml` to match the guest-first auth plan. It skipped the seven services this work does not need to save memory. It wired the CLI's local MCP server at `http://localhost:54321/mcp` into `.kiro/settings/mcp.json` as `supabase-local`. A JSON-RPC `initialize` returned server `supabase` 0.5.6, and the tools list call returned 11 tools, including `list_tables`, `execute_sql` and `apply_migration`. Local was chosen because no hosted project exists yet; it costs $0 and needs no access token.
