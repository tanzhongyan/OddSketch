# Provenance of vendored skills

The `brainstorming` and `writing-plans` skills in this folder come from Superpowers by Jesse Vincent.

- Upstream: [obra/superpowers](https://github.com/obra/superpowers)
- Commit: `22f0b463e7a5e579904dd6211a520321035526f7` (main, 2026-11-03)
- Licence: MIT. It allows use, copying, modification and distribution, on condition that the copyright notice and permission notice are kept in all copies or substantial portions. The full text is below and in `.kiro/skills/LICENSE-superpowers`.
- Vendored: 2026-11-26
- Skills: `skills/brainstorming/` (`SKILL.md`, `builder-check-prompt.md`, `visual-companion.md`, `scripts/`) and `skills/writing-plans/SKILL.md`

Why these two: the owner wants brainstorm, then spec, then plan. `brainstorming` covers the first two and hands off only to `writing-plans`. `writing-plans` hands off to `executing-plans`, `subagent-driven-development` and `using-git-worktrees`; Kiro's own spec task execution replaces all three, so they were not vendored.

The commit `chore(kiro): vendor Superpowers brainstorming and planning skills` holds the upstream files byte for byte. The next commit holds the Kiro adaptation, so `git diff` between the two shows every edit.

## Changes for Kiro

`brainstorming/SKILL.md`:

- Rewrote `description` so Kiro activates it on new-feature and new-spec requests. Upstream said "You MUST use this before any creative work", which would fire on almost any request.
- Added the attribution line under the frontmatter.
- The design doc is now a Kiro spec: `requirements.md` (intent, goals, constraints, numbered requirements with user stories and EARS acceptance criteria) and `design.md` (approaches, decided parts, what is left to the builder, correctness properties) in `.kiro/specs/<kebab-name>/`. Upstream wrote `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`.
- Added the correctness-properties section to `design.md` so the plan can turn properties into property-based tests.
- "Invoke the superpowers:writing-plans skill" became "use the writing-plans skill".
- The builder check asks Kiro's general-purpose sub-agent instead of "dispatch a fresh subagent".
- Removed the Visual Companion (its section, the offer in Play It Back and Show, don't tell, `visual-companion.md` and `scripts/`). It runs a local Node server and browser tab from Superpowers' harness integration; nothing in Kiro starts or wires it. Text sketches, Mermaid diagrams and spikes remain.
- "invoking an implementation skill" in the hard gate became "running spec tasks".

`brainstorming/builder-check-prompt.md`:

- The reviewer reads `requirements.md` and `design.md` in a spec folder, asked through Kiro's general-purpose sub-agent.

`writing-plans/SKILL.md`:

- Rewrote `description` to trigger on a spec that needs its `tasks.md`.
- Added the attribution line under the frontmatter.
- Plans save to `.kiro/specs/<kebab-name>/tasks.md`. Upstream wrote `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md`.
- Removed the `superpowers:using-git-worktrees` context line and the "REQUIRED SUB-SKILL" line in the plan header.
- Tasks are numbered Kiro checkboxes (`- [ ] 1. Name`) with plain-bullet steps and a `_Requirements: 1.1_` line, so one Kiro task is one test cycle. Upstream made every step a checkbox.
- Each `design.md` property becomes a property-based test sub-task (`- [ ] 1.1 Property test: ...`) per `.kiro/steering/testing.md`.
- Example test changed from pytest to Vitest with `make test-unit`, the repo's unit test command.
- Removed the Commit step from each task and "Frequent commits" from the overview; Kiro task execution does not commit and committing stays with the owner.
- Replaced the Execution Handoff (subagent-driven vs native, via `subagent-driven-development` or `executing-plans`) with a hand-off to Kiro's task list in `tasks.md`.

## Upstream licence

```text
MIT License

Copyright (c) 2025 Jesse Vincent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
