# How we write rules

How a rule, guideline, skill, role guide or note is written, sized and placed, so each agent and
human loads what the task needs and nothing contradicts. It applies to everyone who edits one, and
it follows itself: short, sourced, one home per rule, principles and not examples. Where each kind
of knowledge belongs is in [where knowledge lives](where-knowledge-lives.md); this file is how to
write it and how to add or split a part.

## Where each kind of instruction lives

Each kind has the cheapest home that still reaches the work that needs it.

- **The first layer** (the entry file, loaded at the start of every session): only what every task
  needs, and pointers to where the rest is. Everyone pays for it on every task.
- **Path-scoped rules** (guidelines and notes): what a task needs only when it touches certain
  files. They load when a matching file is read, written or edited.
- **Skills**: a procedure, loaded when a task matches its description.
- **Hooks and CI**: anything that must happen every time. A sentence is guidance an agent may miss;
  a hook or a check cannot be skipped. Prefer one, and let the sentence only point at it.
- **Role guides**: what a role does and checks. **Decision records**: why a choice was made.

## The limits

A limit is either **published** by a source, **recommended** by a source, or **ours** with its
reason. Nothing else is a limit. Only the character cap for rules that load on demand and the
skill front matter rules are hard cut-offs in their sources; the line and token figures are guidance there, and a check here holds the
files to them.

| Limit                                        | Number                                                                                                                                                                        | Kind and source                                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A file loaded at the start of every session  | 200 lines                                                                                                                                                                     | Recommended: [memory documentation](https://code.claude.com/docs/en/memory). Imports do not reduce the cost, so the sum counts. |
| A rule that loads on demand, per file        | 40,000 characters                                                                                                                                                             | Published: the same page, for the smaller context window; read the current figure there. A longer file is cut off.              |
| A skill's main file                          | 500 lines, 5,000 tokens                                                                                                                                                       | Recommended: [Agent Skills specification](https://agentskills.io/specification). Detail goes in reference files one level deep. |
| A skill's front matter                       | `name` 1 to 64 characters of lower-case letters, digits and single hyphens, matching its folder; `description` 1 to 1,024 characters; `compatibility`, when present, 1 to 500 | Published: [Agent Skills specification](https://agentskills.io/specification).                                                  |
| Size of an entry file for tools in general   | none                                                                                                                                                                          | Published: [agents.md](https://agents.md) sets none; the nearest file wins, so nest one per area.                               |
| Everything loaded at session start, together | `BUDGET_TOKENS`                                                                                                                                                               | Ours, in `scripts/agent-context.mjs`: it keeps what every task pays for small and leaves room for one index line per note.      |
| A knowledge note                             | its schema                                                                                                                                                                    | Ours, in `docs/knowledge/note-schema.json`: a note is read whole, next to its code.                                             |
| A generated reference page                   | its generator                                                                                                                                                                 | Ours, in `scripts/content-types/render.mjs`: a page is read by people and stays short.                                          |

The strictest figure applies everywhere: the 200-line figure comes from one tool's documentation,
but every tool's entry file is held to it, so what one tool loads is never larger than the
rest.

The code file limit is a code rule (the architecture conventions), not an instruction limit. The
limits from sources are enforced by `npm run agent-context`; a check never enforces a number this
table does not state.

## How to write one

- **Specific and checkable.** Say what to do and how a reviewer sees it was done. Replace a vague
  wish with a concrete instruction or a check.
- **One home per rule.** Link to it, never copy it. A second copy drifts and the two then conflict.
- **Principles, not examples.** State the principle and its reason. Specific numbers, names or the
  conversation that prompted a rule go stale and mislead; put a fact that must be exact in a note
  or a test, where a check keeps it true.
- **No tool-specific text** outside that tool's adapter, and no model names.
- **Move detail down, never delete it.** When a part is too big, move content to the part that
  loads for it, and leave a pointer. A rule that disappears is a rule that is broken again.
- **Hooks and CI over sentences.** If a machine can enforce it, build the check once and drop the
  reminder.

## Skills

A skill follows the published standard, and this file records only what we add to it. Read the
sources before writing or changing one; they decide the format, the frontmatter, the description,
the size and how detail is split into reference files:
[Agent Skills overview](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview),
[authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)
and the open [Agent Skills specification](https://agentskills.io/specification), which the other
tools read too.

Our additions:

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
    words with the skill but need something else, so a skill that fires too eagerly fails.
- **Run them when the skill changes:** `npm run skill-evals -- run <skill>` runs the trigger set
  with the skill-creator tooling and points to the task evals for its with-and-without comparison.
- **A check holds the line:** `npm run skill-evals` fails a skill with no evals or malformed ones.
  Skills still without evals are listed in `scripts/skill-evals-baseline.json`, which may only
  shrink: CI also fails a baseline that grew against `main`.

## How to add or split a part

1. Write the failing test first: a load-trigger test in the style of the `scripts/agent-context.*-split.test.mjs`
   files, built on the shared `scripts/agent-context.testkit.mjs`. It proves each file the part
   governs loads it, files it does not govern do not, and nothing the old text said is lost.
2. Add the part's row to the load map in [`README.md`](README.md): the globs that make it load, and
   the work that needs it. The map is the only place globs are written.
3. Give a split a short entry file that says what each part holds and links to it.
4. Measure with `npm run agent-context -- --for <file>` before and after, for a typical edit of
   each file the part governs: a split must not make an edit load more of what it does not need.
   Record the measured numbers in the pull request.
5. Keep it within the limits above, and the whole session start within `BUDGET_TOKENS`.

**When the first layer is nearly full**, move content down first: to a path-scoped rule, a skill, a
hook or a check. Never raise `BUDGET_TOKENS` without a recorded reason that says what need a lower
layer could not meet.

## Loading caveat

A path-scoped rule loads when a matching file is read, written or edited, or viewed with a
single-file `cat` or `head`. It is not documented to load for work done through `gh`, other shell
commands, MCP tools or the browser, where no file is opened, so assume it does not. Start that
work from `npm run agent-context -- --for <file>` for the files it concerns, and read what it lists.

## Review

Review the instructions for stale or conflicting ones every week, as a step of the
[weekly review](../process/weekly-review.md) that the chief of staff runs, and whenever a layout
changes: the first layer, every rule, skill and role guide. Check each against the code, the checks
and the other instructions; a duplicate is merged into its one home, a stale one fixed or removed.
The findings go to an issue, and a change to a rule is a policy change
([`change-workflow`](../../.agents/skills/change-workflow/SKILL.md#the-path-to-main)).
