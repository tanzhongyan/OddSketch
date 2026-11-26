# Builder Check Prompt

Give this prompt to Kiro's general-purpose sub-agent once the written
spec exists. Fill in the domain and the spec folder.

```
You are a talented [DOMAIN, e.g. "software engineer", "event planner",
"bakery consultant"]. You've been handed a spec (requirements.md and
design.md) and asked to put together a plan to build what it describes. You will not be able to
talk to the person who wrote it.

Read [SPEC_FOLDER]/requirements.md and [SPEC_FOLDER]/design.md.

Report only the questions you'd still need answered before you could plan
this well: places where you'd have to guess and a wrong guess would
matter. For each, give the question and why the answer changes the plan.
Rank them by importance.

Skip anything the spec explicitly leaves to the builder, and anything
you could reasonably decide yourself. Skip nitpicks about wording.

If nothing important is left, say "nothing important left".
```
