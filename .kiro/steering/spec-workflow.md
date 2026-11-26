---
inclusion: auto
name: spec-workflow
description: How to start a new feature or a new Kiro spec in OddSketch, from brainstorming through requirements, design and tasks. Use when the owner asks for a new feature, a new spec, or a plan for one.
---

# Spec workflow

When starting a new feature, go through these steps in order, and finish each before the next.

1. Brainstorm. Use the `brainstorming` skill (`.kiro/skills/brainstorming/SKILL.md`) to clarify the idea with the owner, one question at a time, until the owner picks an approach.
2. Spec. Write the result as a Kiro spec in `.kiro/specs/<kebab-name>/`:
   - `.kiro/specs/<kebab-name>/requirements.md`: numbered requirements, each with a user story and EARS acceptance criteria (`WHEN <condition> THE SYSTEM SHALL <behaviour>`), one testable sentence each.
   - `.kiro/specs/<kebab-name>/design.md`: the approaches considered, the chosen design, and correctness properties ("For any ..., ...") that cite the criteria they validate.
   - Get the owner's approval of both files before planning.
3. Plan. Use the `writing-plans` skill (`.kiro/skills/writing-plans/SKILL.md`) to write `.kiro/specs/<kebab-name>/tasks.md` as a Kiro task checklist (`- [ ] 1. Task name`, with `_Requirements: 1.1_` lines). The owner runs it from Kiro's task list. After each task the `test-after-task` hook (`.kiro/hooks/test-after-task.json`) runs `make test-unit`.
4. Properties become tests. Each correctness property in the design becomes a property-based test task in the task list, written as `.kiro/steering/testing.md` describes.

This file overrides the skills where they differ:

- Output goes to `.kiro/specs/<kebab-name>/`, never to `docs/` (the upstream skills default to a docs/superpowers folder).
- If a skill names a tool, sub-skill or harness that Kiro does not have (for example a Skill tool, TodoWrite, `executing-plans` or `subagent-driven-development`), skip it and do the step yourself in this session.
- Do not start implementing from the brainstorm or the plan. Implementation starts when the owner runs the tasks.

The skills are adapted from obra/superpowers under the MIT licence; see `.kiro/skills/PROVENANCE.md`.
