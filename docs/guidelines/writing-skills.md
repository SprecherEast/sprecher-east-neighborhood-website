# How we write skills

What we add to the published skill standard, when a skill's evals run, and what each run records.
It loads when the work touches a skill or the evals check. What holds for every kind of
instruction (the limits, one home per rule, moving detail down) is in
[how we write rules](writing-rules.md).

## The standard

A skill follows the published standard, and this file records only what we add to it. Read the
sources before writing or changing one; they decide the format, the frontmatter, the description,
the size and how detail is split into reference files:
[Agent Skills overview](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview),
[authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)
and the open [Agent Skills specification](https://agentskills.io/specification), which the other
tools read too.

## Our additions

- **Positive guidance, with the reason.** Say what to do and why. A reason lets the agent decide
  well in the case the step did not foresee; a bare command does not.
- **A prohibition only for a real hazard** (data loss, a leaked secret, an irreversible or shared
  change), and always with the alternative to do instead.
- **Every skill has evals** in `evals/` next to its `SKILL.md`, in the formats the skill-creator
  tooling reads, so no format is ours:
  - `evals/evals.json`: a few realistic tasks as a user would phrase them, each with
    `expected_output` (what good looks like) and `expectations` (checkable statements that say how
    it is checked).
  - `evals/trigger-evals.json`: prompts with `should_trigger`, including near-misses that share
    words with the skill but need something else (often a sibling skill), so a skill that fires
    too eagerly fails.
- **One home per procedure.** Before adding a step, look for the skill or process page that already
  owns it, and link to it. The [instruction audit](../process/instruction-audit.md) lists what
  each skill owns and where its overlaps went.

## When evals run

Model-graded runs cost tokens, so each kind of check runs only where it pays for itself:

- **Every pull request:** the structural check, `npm run skill-evals` (the `Skill evals` required
  check). It fails a skill with no evals or malformed ones, a skill with no model chosen for its
  runs, and a malformed line in the run log. It calls no model. Skills still without evals are
  listed in `scripts/skill-evals-baseline.json`, which may only shrink: CI also fails a baseline
  that grew against `main`.
- **When a skill's files change:** the author runs its trigger evals with
  `npm run skill-evals -- run <skill>` (in a copy of the project that holds every other skill, so
  a near-miss can go to the sibling it was written for), and its task evals (with and without the skill) as the
  skill-creator `SKILL.md` describes, then records them with
  `npm run skill-evals -- record <skill> <benchmark.json>`. Both need a signed-in `claude` on a
  Unix shell; where there is none, say so in the pull request, and the weekly review catches it.
- **In the weekly review:** `npm run skill-evals -- due` lists every skill whose current files
  lack a passing trigger run on each of its models and a task run on record; those, and only those, are run (with `--why weekly`) and recorded
  through one issue, as the [weekly review](../process/weekly-review.md) says.

## What each run records

Each run adds one line to `scripts/skill-evals-runs.jsonl`: the time, the skill, the kind of run,
why it ran, the model it actually ran on, its token use, its passes out of its cases, and a
fingerprint of the skill's files, which is how `due` knows the run still describes them.

- **A trigger line** has `tokens`: new tokens (input, cache writes and output), counted as the
  [agent runs page](../process/agent-runs.md#token-use-per-run) counts them, with cache reads in
  their own field.
- **A task line** has no `tokens`, because skill-creator does not report new tokens for the runs it
  starts. It has `benchmark_tokens`, the total each subagent reported in its `timing.json`, and
  `benchmark_tokens_complete`, false when some run had none, so the figure is short. The two are
  not comparable: read them apart.

A failed or empty run is recorded too, for its cost, and leaves the skill due; a run whose calls
never reached a model (a signed-out `claude`) is not a run and records nothing. Trigger runs load
the project's settings only, so the account's own skills and plugins stay out of them. The line is
committed with the change it tested, so the cost of each skill is visible over time.

## Which models a run uses

`scripts/skill-evals-models.json` lists, for each skill, every model alias that runs it here, with
the reason, and its evals run on each, as the
[model selection](../process/agent-runs.md#model-selection) of the agent runs page says; this file
adds no rule of its own. The check accepts only aliases (`haiku`, `sonnet`, `opus`), never a
version, so the list does not go stale when a model does. It also reads `.claude/agents/`: an agent's
model is a tier of every skill its file and role guide name, and of the skills its own skill names
in turn, and the reviewer also runs on the strongest tier its adapter names. A skill that leaves such
a tier out fails the check. It is a floor: it adds tiers for skills an agent names and never flags an
extra one.
