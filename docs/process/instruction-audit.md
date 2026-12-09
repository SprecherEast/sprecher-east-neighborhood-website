# Instruction audit

Every skill, agent, role guide, process page, guideline and Claude Code rule, with what it is for,
when it loads, what it overlaps, when it was last used and whether it stays. The
[weekly review](weekly-review.md) re-checks the verdicts (its step 8) and an issue changes this
page. How each kind is written: [how we write rules](../guidelines/writing-rules.md) and
[how we write skills](../guidelines/writing-skills.md).

Audited on 2026-12-05 (#1716, the owner's decisions of 2026-12-04 and 2026-12-05). **Used** is the
last time a merged pull request description named the item, with how many named it, read from all
573 pull requests merged from 2026-10-22 to 2026-12-05 (role guides by their file name, which is
how briefs and descriptions name them). **Changed** is the last commit that touched the file.
Verdicts: **keep**, **merge into** (the content moved there, nothing dropped, links fixed) or
**retire**, each with its reason.

## Skills (`.agents/skills/`)

Each loads when a task matches its description (Claude Code lists every description at session
start). Every kept skill has evals and a model chosen for its runs
([how we write skills](../guidelines/writing-skills.md#when-evals-run)).

| Skill                             | For                                                      | Overlaps, and where it went                                                                                               | Used (count)     | Changed    | Verdict                                                                                                 |
| --------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| `change-workflow`                 | The path from issue to merge                             | Links `stacked-prs`, `pr-review`, `wrapped` for their steps instead of copying them                                       | 2026-11-29 (14)  | 2026-11-28 | Keep: the one home of the path to `main`                                                                |
| `chief-of-staff`                  | Session start, grooming, overlap check, claim, briefs    | Now holds the claim steps `project-tracking` also carried, with the list of issues in progress the manual comparison used | 2026-11-29 (14)  | 2026-11-28 | Keep: the claim has one home here, beside the scripted overlap check it follows                         |
| `make-illustration`               | Pictures for posts and events                            | Ends with `visual-design-review`; the rules live in the images guideline                                                  | 2026-11-27 (6)   | 2026-11-27 | Keep: the only procedure for the generator                                                              |
| `outsider-review`                 | Read-only outside look at recent merges                  | Differs from the weekly review: no checklist, and it can pause dispatching                                                | 2026-11-28 (1)   | 2026-11-27 | Keep: new, too few runs to judge; revisit after four weeks                                              |
| `pr-review`                       | The independent review                                   | Now also holds the severity examples the reviewer's role guide repeated                                                   | 2026-12-05 (464) | 2026-11-28 | Keep: the one review procedure                                                                          |
| `project-tracking`                | Reading and filing work on GitHub, the weekly report     | Its claim steps moved to `chief-of-staff` §3, which runs the scripted check; it keeps the rule that a claim comes first   | 2026-11-29 (18)  | 2026-11-28 | Keep, claim merged into `chief-of-staff`                                                                |
| `refactor-to-ports`               | Moving an existing area onto its own ports               | Written from the Events pilot; links decision 0026 for the shapes and `write-code` for placement and tests                | 2026-12-09 (new) | 2026-12-09 | Keep: new, too few runs to judge; revisit after four weeks                                              |
| `self-review`                     | The author's pass before a PR                            | `.claude/skills/simplify` is its Claude Code alias                                                                        | 2026-11-29 (28)  | 2026-11-28 | Keep: a gate in the guard rails                                                                         |
| `stacked-prs`                     | Native stacks for dependent PRs                          | The account's general `stacked-prs` skill covers any repository; this one holds the repo's rules                          | 2026-11-28 (4)   | 2026-11-28 | Keep: rarely needed, required when it is                                                                |
| `vercel-composition-patterns`     | Component API patterns, vendored from Vercel             | Read by `self-review` and `pr-review` as a reference                                                                      | 2026-11-07 (2)   | 2026-11-22 | Keep: an established upstream source the reviews point to; its use shows in their steps, not in PR text |
| `vercel-react-best-practices`     | React and Next.js performance, vendored from Vercel      | Same as above                                                                                                             | 2026-10-26 (1)   | 2026-11-22 | Keep, same reason                                                                                       |
| `vercel-web-interface-guidelines` | Web interface rules for UI code, vendored from Vercel    | Read by `self-review` and `pr-review` for UI changes; `visual-design-review` judges the rendered page                     | 2026-12-06 (new) | 2026-12-06 | Keep: an established upstream source, pinned to a commit; its live-fetching wrapper is not adopted      |
| `visual-design-review`            | Screenshots at six widths, both themes                   | Called by `self-review` and `make-illustration`                                                                           | 2026-11-29 (11)  | 2026-11-28 | Keep: the one visual check, required for every UI change and every image                                |
| `wrapped`                         | After a merge: deploy, site, issues, sync                | None                                                                                                                      | 2026-12-05 (27)  | 2026-11-22 | Keep: the only check that a merge reached the live site                                                 |
| `write-code`                      | Where code goes and how it is written                    | Points to decision 0026 and its model file; the reviews link it                                                           | 2026-11-29 (19)  | 2026-11-28 | Keep: the short path through the architecture, used before every code change                            |
| `.claude/skills/*`                | Claude Code pointers to the skills above, and `simplify` | Pointers only, by design                                                                                                  | 2026-11-28 (5)   | 2026-11-22 | Keep: Claude Code finds skills there                                                                    |

## Agents (`.claude/agents/`)

Each registers a role for Claude Code and points to its skill or role guide, which holds the text.
Agents are counted by the name they are started with, in backticks for `worker`; `chief-of-staff`
and `qa-reviewer` share that name with a skill or role guide, so their counts include those.

| Agent               | For                                  | Loads                      | Used (count)    | Changed    | Verdict                                                                                  |
| ------------------- | ------------------------------------ | -------------------------- | --------------- | ---------- | ---------------------------------------------------------------------------------------- |
| `chief-of-staff`    | The session the owner talks to       | Default agent of a session | 2026-11-29 (14) | 2026-11-27 | Keep: it holds the chief's tool limits, which only an agent file can set                 |
| `worker`            | One issue from claim to merge        | Started by the chief       | 2026-11-24 (3)  | 2026-11-28 | Keep: every issue runs in one                                                            |
| `qa-reviewer`       | The fresh reviewer of a pull request | Started per pull request   | 2026-11-24 (8)  | 2026-12-05 | Keep: every pull request needs a fresh reviewer; its description now names only that job |
| `outsider-reviewer` | The outside look                     | Started by the chief       | 2026-11-28 (1)  | 2026-11-27 | Keep: its read-only tool limits need an agent file                                       |

## Role guides (`docs/roles/`)

They load by name when a brief lists them ([how a guide is loaded](../roles/README.md#how-a-role-guide-is-loaded)).

| Guide                                                                                                                                                               | Overlaps, and where it went                                                                                                                            | Used (count)   | Verdict                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------ |
| `qa-reviewer`                                                                                                                                                       | Its six-step review process restated `pr-review` with other wording, so a reviewer could follow it and skip the policy, guard-rail and behavior checks | 2026-11-24 (4) | Keep, review process merged into `pr-review`; the domain checklists stay |
| `worker`                                                                                                                                                            | None                                                                                                                                                   | 2026-11-29 (5) | Keep: the worker agent works from it                                     |
| `README`                                                                                                                                                            | None                                                                                                                                                   | 2026-11-29 (5) | Keep: the index and the loading rule                                     |
| `backend-eng`, `cms-eng`, `content-lead`, `events-mgr`, `frontend-eng`, `legal-compliance`, `media-mgr`, `ops-lead`, `seo-specialist`, `ui-designer`, `ux-designer` | Checklists point to the guidelines rather than copying them                                                                                            | 2 to 9 each    | Keep: briefs name them for the work they cover                           |

## Process pages (`docs/process/`)

The ones the load map lists load when a matching file is opened; the others are read by hand.

| Page                         | For                                       | Overlaps, and where it went                                      | Used (count)    | Verdict                                                                       |
| ---------------------------- | ----------------------------------------- | ---------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------- |
| `project-management`         | Levels, labels, board, Ready, Done, claim | The claim rule stays here; its commands are in `chief-of-staff`  | 2026-11-26 (32) | Keep: the one home of how work is tracked                                     |
| `planning-model`             | Layers and naming                         | Principles; the playbook applies them                            | 2026-11-23 (4)  | Keep: the decision tree grooming uses                                         |
| `grooming-playbook`          | Board-move criteria, triggers, sweep      | Commands live in the skills                                      | 2026-11-23 (7)  | Keep: the criteria the chief applies                                          |
| `agent-operating-model`      | Who does what, scrutiny levels            | Links the feedback loop's new home                               | 2026-11-29 (12) | Keep: the one page on how the team is organized                               |
| `weekly-review`              | The weekly retrospective                  | Now holds the feedback loop, and step 8 runs the due skill evals | 2026-11-29 (4)  | Keep: the review the improvement loop runs on                                 |
| `feedback-loop`              | Fixing repeated failures at the root      | A planned part of the weekly review on its own page              | 2026-11-24 (1)  | Merged into `weekly-review` ("Fixing at the root"); links fixed               |
| `watch-list`                 | What to watch, and where the signal is    | Links the feedback loop's new home                               | 2026-11-24 (3)  | Keep: the signals the session start and the sweep read                        |
| `board-status-rule`          | What each card should say                 | Describes a tested function                                      | 2026-11-23 (2)  | Keep: the description of the planner's rule                                   |
| `issue-and-pr-checks`        | The issue check and the PR gate           | The filing checklist is generated from it                        | 2026-11-19 (5)  | Keep: the source of the rule IDs                                              |
| `filing-checklist`           | Read before filing                        | Generated                                                        | 2026-11-29 (5)  | Keep: `AGENTS.md` sends every filer to it                                     |
| `start-a-session`            | How each tool starts                      | None                                                             | 2026-11-26 (7)  | Keep: the only page for tools other than Claude Code                          |
| `waits-for-owner`            | The `needs owner` rule                    | `AGENTS.md` links it                                             | 2026-11-23 (3)  | Keep: the rule the never-list points to                                       |
| `preview-sign-in`            | Signing in to a preview                   | None                                                             | 2026-11-21 (2)  | Keep: keeps preview passwords out of chats                                    |
| `chief-of-staff-manual-test` | The manual test of the chief's limits     | Not run yet                                                      | 2026-11-24 (4)  | Keep until its run is recorded; then fold its result into the operating model |
| `instruction-audit`          | This page                                 | None                                                             | new             | Keep: the record the weekly review re-checks                                  |

## Guidelines (`docs/guidelines/`)

The [load map](../guidelines/README.md) says when each loads.

| Guideline                                                                                                                                                                                                        | Overlaps, and where it went                                             | Used (count)    | Verdict                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------- |
| `writing-rules`                                                                                                                                                                                                  | Its skills section loaded for every guideline, role guide and note edit | 2026-12-05 (9)  | Keep; the skills section moved to `writing-skills`                                                          |
| `writing-skills`                                                                                                                                                                                                 | The skills section, plus when evals run and what a run records          | new             | Keep: loads only for skills and the evals check                                                             |
| `guard-rails`, `development` and its three parts, `security` and its five parts, `nextjs-tailwind` and its two parts, `payload-cms`, `components-and-content`, `ui-ux-design`, `where-knowledge-lives`, `README` | Already split by topic so an edit loads its part                        | 2 to 48 each    | Keep: each is the one home of its topic and loads only for its files                                        |
| `images`                                                                                                                                                                                                         | The rules `make-illustration` and `visual-design-review` apply          | 2026-12-03 (20) | Keep: the one home of the image rules                                                                       |
| `brand-voice`, `editorial-integrity`, `content-marketing`, `social-media`                                                                                                                                        | Read by hand and by the content pipeline in `intelligence/`             | 1 to 20 each    | Keep: the content pipeline and `AGENTS.md` point to them; `content-marketing` has stale agent names (#1748) |
| `frontend-patterns/` (README and four pages)                                                                                                                                                                     | Tested snippets the UI guidelines point to                              | 2026-12-05 (9)  | Keep: read by hand when a pattern is needed                                                                 |

## Claude Code rules (`.claude/rules/`)

| Rule                | For                                                        | Loads                                                                   | Verdict                                               |
| ------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------- |
| `claude-code-setup` | What only Claude Code needs: skills, models, hooks, agents | When the work touches `CLAUDE.md`, `.claude/`, `.agents/` or `.github/` | Keep: the adapter's lower layer (used 2026-11-29, 13) |
| `generated/`        | Copies of the load-map references, with their globs        | Built at session start, not in git                                      | Keep: build output, edited through its sources        |

## Follow-ups found, not fixed here

- `content-marketing` still addresses agents by their old role tags: #1748.
- The deploy does not wait for `Skill evals`: added to #736, which already decides which checks the
  deploy waits for.
- The first recorded model-graded runs, the skill descriptions in the third person that the agent
  setup audit handed over, and aligning the models file with its model selection: #1749.

## Account skills that load alongside ours

Skills installed in the owner's Claude account load in every session here too. Nothing in his
account is changed by this repository; he decides what to switch off. The ones that overlap a repo
skill, and so can be picked instead of it:

- the general `stacked-prs` skill (this repo's `stacked-prs` holds the repo's rules)
- the engineering plugin's `code-review`, `deploy-checklist`, `standup`, `documentation`,
  `testing-strategy`, `architecture` and `tech-debt` skills (they overlap `pr-review`,
  `change-workflow` and `wrapped`, `project-tracking`, the documentation guideline, `write-code`,
  the decision records and the weekly review)
- the design plugin's `design-critique`, `accessibility-review` and `design-system` skills (they
  overlap `visual-design-review` and the UI kit's notes)

Document, slide, spreadsheet and video skills and the personal-assistant skills do not overlap a
repo skill; in this repository they only add descriptions to every session.
