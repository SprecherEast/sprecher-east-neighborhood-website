# Agent runs

What starts agent work, which model each kind of run uses, and how much each run spends. It applies
to every tool; what is specific to one tool is in its adapter. The check of the whole setup against
the published guidance, with its sources and open gaps, is the
[agent setup audit](agent-setup-audit.md) (#1719).

## What starts a run

One line per trigger: what fires it, who owns it, and what it may change. A trigger that is not
listed here does not start agent work; add the line in the same pull request that adds the trigger.

| Trigger                                                            | Owner          | Starts                                                             | May change                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A session opened in the project in Claude Code (local, web, phone) | Owner          | The chief of staff ([start a session](start-a-session.md))         | Issues, comments, labels and milestones; never code, pushes or merges. While the owner is talking to it, routine items that are ready, published or taken back, and a wrong link's address or the last day of a post's news set ([the interim rule](../../.agents/skills/chief-of-staff/SKILL.md#10-routine-items-while-the-daily-run-is-off)) |
| A headless run in the project with no agent named                  | Owner          | The chief of staff, as above                                       | As above but never publishing, within the run's own tool list ([unattended runs](#unattended-runs))                                                                                                                                                                                                                                            |
| The chief of staff hands over a Ready issue                        | Chief of staff | One worker, in its own branch and worktree                         | Its branch, its pull request and its issue's comments; it merges only what the review allows                                                                                                                                                                                                                                                   |
| A pull request needs its independent review                        | Chief of staff | A fresh reviewer that did not write it                             | Review comments only                                                                                                                                                                                                                                                                                                                           |
| Five to ten merged pull requests, or a week                        | Chief of staff | The outsider reviewer                                              | Nothing: it reports                                                                                                                                                                                                                                                                                                                            |
| A week passes, or the owner asks                                   | Chief of staff | The [weekly review](weekly-review.md)                              | Issues and comments; a rule change goes through a pull request the owner decides                                                                                                                                                                                                                                                               |
| A session in another tool given one issue                          | Owner          | A worker on that issue ([start a session](start-a-session.md))     | As a worker                                                                                                                                                                                                                                                                                                                                    |
| The daily evening schedule in the owner's account                  | Owner          | The [neighborhood scout](../knowledge/scheduled-tasks.md)          | Its own report, one notification and drafts of accepted items; never a publish, an issue or a pull request                                                                                                                                                                                                                                     |
| **Off until #2202:** the daily schedule after the scout's          | Owner          | The [daily publishing run](../../intelligence/daily-publishing.md) | One picture pull request, which it merges once reviewed and green; its own report; one stall issue; routine items it publishes or takes back                                                                                                                                                                                                   |

GitHub events also run fixed scripts with no model. They are not agent runs, but they change the
same issues and pull requests, so they are listed too:

| Trigger                                                                                                               | Owner    | Runs                                                                                    | May change                                       |
| --------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- | ------------------------------------------------ |
| An issue opened or edited                                                                                             | Ops lead | The issue label rules (`issue-labels.yml`)                                              | The issue's labels                               |
| An issue's labels, milestone or state change                                                                          | Ops lead | The issue check (`issue-policy.yml`, [the rules](issue-and-pr-checks.md))               | The `needs grooming` label and one comment       |
| An issue opened, reopened, assigned, labeled, unlabeled, edited or given a milestone, or a `### [STEP]` comment on it | Ops lead | The board rule (`planner-board.yml`, [the rule](board-status-rule.md))                  | The issue's card on the project board            |
| A pull request opened, pushed, edited, reopened or marked ready                                                       | Ops lead | The labeler (`labeler.yml`) and the pull request gate (`pr-policy.yml`)                 | The pull request's labels; the gate only reports |
| A pull request merged                                                                                                 | Ops lead | The fix summary (`issue-fix-summary.yml`)                                               | One comment on the closed issue                  |
| A pull request labeled `preview`, pushed or closed                                                                    | Ops lead | The pull request preview (`preview.yml`)                                                | Its preview and one comment                      |
| A push to `main`                                                                                                      | Ops lead | CI, then the deploy (`ci.yml`)                                                          | Production, once every required check passes     |
| Daily schedules                                                                                                       | Ops lead | The dependency audit (`lint.yml`) and the preview sweep (`preview-sweep.yml`)           | The audit nothing; the sweep expired previews    |
| Weekly schedule                                                                                                       | Ops lead | Dependabot (`.github/dependabot.yml`)                                                   | Opens dependency pull requests                   |
| A hand start (`workflow_dispatch`)                                                                                    | Owner    | The deploy, the planner check, the preview sign-in, the board report, the preview sweep | What each workflow says                          |

Pull request events run on `pull_request`, never `pull_request_target`, which GitHub blocks in
public repositories (a test refuses it). So the labeler reads its rules from the pull request's own
branch, and is skipped for a fork or Dependabot, whose read-only token can't label; for the same
reason a fork's merged pull request gets no fix summary comment.

## Model selection

Each kind of run gets the smallest model tier and effort that does it well (the strongest-tier review follows the current rule until the scrutiny levels take effect, #1450), because a stronger tier
costs more per token and the gain is in judgment, not in typing. The adapter maps the tiers to its
tool's model names; this section is the one place the choice and its reasons are written.

| Run                                                                                                                                                                 | Tier and effort                         | Why                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The chief of staff: planning, grooming, writing issues and briefs                                                                                                   | Strongest, high                         | Its issue text is what the worker builds from, so a gap here costs a whole run later                                                                                                                                                                                                       |
| A review of sign-in, accounts, access rules, migrations, the deploy, server scripts, secrets, security code or the process itself (rules, skills, hooks, workflows) | Strongest, high                         | The costliest mistakes are in these paths ([how much scrutiny](agent-operating-model.md#6-how-much-scrutiny-a-change-gets))                                                                                                                                                                |
| A worker implementing a groomed issue                                                                                                                               | Standard, medium                        | A groomed issue says what to build; the standard tier handles most coding well and costs less                                                                                                                                                                                              |
| Making an illustration, and judging one                                                                                                                             | Strongest, high, always the newest Opus | The owner's decision (2026-12-28, voice, #2185): a picture is never made by a smaller model. Its judge is as strong, so a scene that makes no sense is caught                                                                                                                              |
| Any other review, and the outsider review                                                                                                                           | Standard, medium                        | Checking a diff against written criteria                                                                                                                                                                                                                                                   |
| Skill evals                                                                                                                                                         | Every tier that runs the skill here     | A skill is tested with every model that uses it ([skill authoring](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#test-with-all-models-you-plan-to-use)); each run records its cost, and a tier is dropped only when it no longer runs the skill (#1716) |
| Other checks with a fixed verdict                                                                                                                                   | The smallest that stays stable          | Run often; a cheaper tier replaces one once its runs give the same verdict twice                                                                                                                                                                                                           |

- **Name a tier by its alias, never a pinned version,** so the setup moves to each new model
  without an edit. A pinned version is for a reproducible comparison only, and says why.
- **Never a tier that can bill past the plan in an unattended run.** The adapter names it.
- **A stronger tier is a decision, not a habit:** raise it for one run when the work needs it, and
  say why on the issue.

Sources: Anthropic's cost guidance keeps the standard tier for most coding and the strongest for
complex architecture and multi-step reasoning, with the smallest for simple subagent tasks
([manage costs](https://code.claude.com/docs/en/costs#choose-the-right-model)); its hybrid setting
plans on the strongest tier and implements on the standard one
([model configuration](https://code.claude.com/docs/en/model-config#opusplan-model-setting)); and
aliases follow the recommended version as it changes
([model aliases](https://code.claude.com/docs/en/model-config#model-aliases)). A skill is tested on
every model it runs with ([skill authoring](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices#test-with-all-models-you-plan-to-use)).

## Token use per run

Every run's token use is recorded from the tool's own usage reporting, totalled per model, and held
against a budget, so a run or a week that spends too much is seen while it happens.

- **What counts.** A run is one session with every subagent it started. The budget counts **new
  tokens**: input, cache writes and output. Cache reads are shown apart and not budgeted: they
  re-read context already paid for, at a tenth of the input price or less
  ([prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)), and
  would hide everything else.
- **The budget** is in [`scripts/agent-usage-budget.json`](../../scripts/agent-usage-budget.json):
  one figure per run and one for the last seven days. The starting figures are a guess; the weekly
  review sets them from what the ledger shows, through a pull request.
- **The warning** appears once per limit per run, when the run or the week goes over, and says to
  finish the current step, hand off with a comment if the work is not done, and tell the owner. It
  never stops the run.
- **The ledger** is one line per run in the clone's git folder, so every worktree of a clone adds to
  the same week and nothing is committed. `npm run agent-usage` prints the last seven days by run,
  with the models each used.
- **Known limits,** accepted for a simple warning: the transcript can lag the response at the end
  of a turn ([hooks](https://code.claude.com/docs/en/hooks#common-input-fields)), so a run limit
  crossed in a session's last turn is recorded but never warned, and a week limit crossed then is
  warned in the next run; two sessions writing at the same moment can lose one update until the next
  turn rewrites it, and an update lost at the end of a session stays lost; a resumed session counts
  its whole total in the week it last ran; and a forked session, which copies the history under a
  new id, counts the copied part again.
- **Where the numbers come from.** Claude Code: a hook reads the session's transcript and its
  subagents' transcripts at the end of each turn and at the end of the session
  ([where transcripts live](https://code.claude.com/docs/en/claude-directory),
  [counting each response once](https://code.claude.com/docs/en/agent-sdk/cost-tracking)). A
  headless run can also report its own total with JSON output
  ([headless runs](https://code.claude.com/docs/en/headless)). Other tools do not feed the ledger
  yet; until they do, read their own usage reporting (follow-up in the
  [audit](agent-setup-audit.md)).

The code is `scripts/agent-usage.mjs` (tool-neutral) and the hook in `.claude/hooks/usage.mjs`.

## Unattended runs

A run nobody watches keeps the permission checks on: it uses a non-interactive permission mode with
an exact list of allowed tools, never a mode that skips the checks
([permission modes](https://code.claude.com/docs/en/permission-modes)). The project settings turn
that mode off ([permissions](https://code.claude.com/docs/en/permissions)); that is the control.
The Bash hook adds a best-effort early refusal with the reason: it sees the usual forms (a wrapper
such as `env` or `timeout`, a leading variable, `npx`, a shell's `-c` script), not every way a shell
can build a command; the [audit](agent-setup-audit.md#hooks-and-checks) names the gaps. A nested run
started without the project's settings (`--setting-sources user`) does not get the settings key, so
there the hook is the only layer. The settings an unattended run needs, and the test
that an unlisted command is refused, are planned in #697.
