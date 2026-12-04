---
inclusion: always
---

# Tech

The product's tech decisions (Supabase, realtime model, CNN pipeline, moderation, day-1 spikes) live in the Stack and design section of `ARCHITECTURE.md`:

- Stack, realtime model, CNN pipeline and decisions: #[[file:ARCHITECTURE.md]]

Repo rules come from elsewhere:

- `AGENTS.md` is the source of truth for repo rules, layer boundaries and the verification gates (`make verify` while working, `make check` before merging).
- Kiro already loads `AGENTS.md` as always-on steering, so it is not referenced again here.
- Do not restate `AGENTS.md` rules in steering. A copy drifts, and the copy is the one that ends up wrong.
- `ARCHITECTURE.md` adds product choices on top of the template stack in `AGENTS.md`. If the two disagree, stop and ask instead of picking one.
- A new library named in `ARCHITECTURE.md` (Supabase client, a CNN runtime) is still a new direct dependency and follows the `AGENTS.md` dependency rule.
