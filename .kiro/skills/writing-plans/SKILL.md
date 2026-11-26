---
name: writing-plans
description: Use when a Kiro spec in .kiro/specs/<name>/ has an approved requirements.md and design.md and needs its tasks.md, or when asked to plan how to implement a spec or a multi-step feature, before touching code.
---

Adapted from [obra/superpowers](https://github.com/obra/superpowers) (MIT License, Copyright (c) 2025 Jesse Vincent) at 22f0b463e7a5e579904dd6211a520321035526f7. Changes are listed in `.kiro/skills/PROVENANCE.md`.

# Writing Plans

## Overview

Write implementation plans for an engineer who has not seen this codebase or this spec. Assume they write idiomatic code in the project's language once they know the exact interface and the exact test, and that they will make a reasonable choice wherever the plan leaves one open. What they cannot know is what you decided: which files, which names and signatures, which values from the spec, which tests prove each task. Document those. Give them the whole plan as bite-sized tasks. DRY. YAGNI. TDD.

**Announce at start:** "I'm using the writing-plans skill to create the implementation plan."

**Save plans to:** `.kiro/specs/<kebab-name>/tasks.md`, next to the spec's `requirements.md` and `design.md`.
- (User preferences for plan location override this default)

## Scope Check

If the spec covers multiple independent subsystems, it should have been broken into sub-project specs during brainstorming. If it wasn't, suggest breaking this into separate plans — one per subsystem. Each plan should produce working, testable software on its own.

## File Structure

Before defining tasks, map out which files will be created or modified and what each one is responsible for. This is where decomposition decisions get locked in.

- Design units with clear boundaries and well-defined interfaces. Each file should have one clear responsibility.
- You reason best about code you can hold in context at once, and your edits are more reliable when files are focused. Prefer smaller, focused files over large ones that do too much.
- Files that change together should live together. Split by responsibility, not by technical layer.
- In existing codebases, follow established patterns. If the codebase uses large files, don't unilaterally restructure - but if a file you're modifying has grown unwieldy, including a split in the plan is reasonable.

This structure informs the task decomposition. Each task should produce self-contained changes that make sense independently.

## Task Right-Sizing

A task is the smallest unit that carries its own test cycle and is worth a
fresh reviewer's gate. When drawing task boundaries: fold setup,
configuration, scaffolding, and documentation steps into the task whose
deliverable needs them; split only where a reviewer could meaningfully
reject one task while approving its neighbor. Each task ends with an
independently testable deliverable.

## Step Granularity

**Each step is one action with a checkable result:**
- "Write the failing test" - step
- "Run it to make sure it fails" - step
- "Implement the minimal code to make the test pass" - step
- "Run the tests and make sure they pass" - step

## Plan Document Format

`tasks.md` is a Kiro task list: Kiro shows each top-level checkbox as a
task the owner can start, and runs independent tasks together on "Run
all Tasks". So every task is a numbered checkbox, and the steps inside
it are plain bullets, not checkboxes, so one Kiro task is one test cycle.

**Every plan MUST start with this header:**

```markdown
# Implementation Plan: [Feature Name]

**Goal:** [One sentence describing what this builds]

**Architecture:** [2-3 sentences about approach]

**Tech Stack:** [Key technologies/libraries]

**Spec:** `.kiro/specs/<kebab-name>/requirements.md` and `design.md` — the
plan argues from the spec, so executors read both.

## Global Constraints

[The spec's project-wide requirements — version floors, dependency limits,
naming and copy rules, platform requirements — one line each, with exact
values copied verbatim from the spec. Every task's requirements implicitly
include this section.]

## Review Focus

[The five input classes or failure modes the spec implies but no task's
tests exercise that are most likely to bite a person using this software
— one line each, naming the input or condition and the behavior a
reasonable person would expect, most likely first. The spec is a vision
document: it says what the software must do, not everything it will
meet, and its silence on an input is not permission for that input to
break the program. Write the list here, once, with the spec in front of
you. Then, for each line, add the test that pins it to the task that
owns the code, in that task's own step style.]

## Tasks
```

## Task Structure

````markdown
- [ ] 1. [Component Name]
  - Files: create `exact/path/to/file.ts`; modify `exact/path/to/existing.ts:123-145`; test `exact/path/to/file.test.ts`
  - Consumes: [what this task uses from earlier tasks — exact signatures]
  - Produces: [what later tasks rely on — exact function names, parameter
    and return types. A task's implementer sees only their own task; this
    line is how they learn the names and types neighboring tasks use.]
  - Step 1: write the failing test `specific behavior`:

    ```ts
    it("specific behavior", () => {
      expect(fn(input)).toEqual(expected);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "fn is not defined"
  - Step 3: implement `fn(input: InputType): ResultType` in `exact/path/to/file.ts`.
    One line on the approach when the signature and the test leave a choice
    (which library call, which data structure); a code block only for an
    algorithm they do not determine.
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 1.1, 1.2_

- [ ] 1.1 Property test: [Property N from design.md]
  - For any [inputs], [property], as a property-based test in `exact/path/to/file.test.ts`
  - _Validates: 1.2_
````

Each correctness property in `design.md` gets its own sub-task under the
task that owns the code, written as a property-based test as
`.kiro/steering/testing.md` describes. The first plan that needs a
property-based testing library adds it in its first task, following the
dependency rule in `AGENTS.md`.

## What a Step Contains

A step is done when the implementer can write exactly one reasonable thing
from it. That is the whole requirement: unambiguous, not complete. Each kind
of step carries what makes it unambiguous and nothing more:

- **A test step:** the test's name and its assertions, as code, with the
  spec's exact values in them.
- **A code step:** the exact signature (name, parameters, return type), the
  file it lives in, and the specific values the spec pins. The implementer
  writes the body. A body appears only for an algorithm the signature and
  tests do not determine, or for exact copy the spec fixes.
- **A verification step:** the command to run and the output that means it
  passed.
- **A reference to another task:** that task's Produces line says what
  to use; the plan does not repeat that task's code.

A plan is the set of decisions the implementer cannot make alone. A plan
longer than the code it describes has written the code instead. Lines that
decide nothing ("TBD", "handle edge cases", "add appropriate validation",
"write tests for the above", a type or function no task defines) are the
opposite failure, and the self-review catches both.

## Self-Review

After writing the complete plan, look at the spec with fresh eyes and check the plan against it. This is a checklist you run yourself — not a subagent dispatch.

**1. Spec coverage:** Skim each section/requirement in the spec. Can you point to a task that implements it? List any gaps.

**2. Step scan:** Every step must let the implementer write exactly one reasonable thing, and no step may carry more than that: a line that decides nothing is a gap, a function body the signature and tests already determine is a transcript. Fix both.

**3. Type consistency:** Do the types, method signatures, and property names you used in later tasks match what you defined in earlier tasks? A function called `clearLayers()` in Task 3 but `clearFullLayers()` in Task 7 is a bug.

**4. Review Focus:** For each input class or failure mode the spec implies, is there a task whose tests exercise it? The five uncovered ones most likely to bite a person go in the Review Focus section, and each line there gets its test added to the owning task. An empty section means you checked and found none, not that you skipped the check.

**5. Proportion:** Compare the plan's length to the spec's. A plan several times longer than the spec it implements is a transcript of the program, not a plan. If code blocks are most of the document, replace bodies with signatures, test names and assertions, and check that each step is still unambiguous.

If you find issues, fix them inline. No need to re-review — just fix and move on. If you find a spec requirement with no task, add the task.

## Execution Handoff

After saving and self-reviewing the plan, link it for your human partner
to read, and stop:

**"Plan complete and saved to `.kiro/specs/<kebab-name>/tasks.md`. Please review the plan. Does it capture what you want? When it does, start the tasks from Kiro's task list in `tasks.md`, one at a time or with Run all Tasks."**

Do not start implementing in this session. After each task, the
`test-after-task` hook in `.kiro/hooks/` runs `make test-unit`.
