# How we work: planning and tracking

How work is organized on GitHub: what each level means, how work flows, what the board shows,
and when work is ready or done. It applies to every person and agent. How a change reaches `main`
is in [`AGENTS.md`](../../AGENTS.md). Where the work is heading is in the
[roadmap](../product/roadmap.md). The [`project-tracking`](../../.agents/skills/project-tracking/SKILL.md)
skill is the step-by-step version for agents.

The agent team's model is the [agent operating model](agent-operating-model.md); layers and
naming are the [planning model](planning-model.md); grooming, board moves and the sweep are the
[grooming playbook](grooming-playbook.md). GitHub is the only tracker for new work.

Changing a rule here (how the team works: the flow rules, Ready or Done, the levels, the board's
columns and fields) is a policy change, so the owner agrees first ([`AGENTS.md`](../../AGENTS.md),
step 3). Fixing wording, links or facts isn't.

## Levels of work

| Level         | Answers                                            | Size                   | On GitHub                                                |
| ------------- | -------------------------------------------------- | ---------------------- | -------------------------------------------------------- |
| Vision        | Why does the site exist?                           | years                  | [`docs/product/vision.md`](../product/vision.md)         |
| Milestone     | What outcome is done, and how do we know?          | several capabilities   | A milestone; a due date only for a real date             |
| Epic          | What capability is part of that outcome?           | several related issues | An issue labeled `epic`, with sub-issues                 |
| Feature, task | What does a user get? What single change ships it? | a day or a few         | A sub-issue of its epic, if it has one; one PR closes it |
| Bug           | What's broken?                                     | S to L                 | A sub-issue of its epic, if it has one; one PR closes it |

Rules:

- **Every feature, task and bug sits in a milestone; an epic is optional,** for multi-part work
  ([the rule](../../AGENTS.md#one-issue-one-pull-request)).
- **Every epic belongs to a milestone.** Unscheduled epics, and foundation work done step by step
  alongside the milestones (#127), sit in the catch-all Backlog milestone until they're planned.
- **A milestone is an outcome with a done test** (the Backlog milestone is the one exception,
  [planning model](planning-model.md#milestone)), one per issue, and has a due date only when a
  real date exists (a date the owner decides counts).
- **One PR closes one issue** ([the rule](../../AGENTS.md#one-issue-one-pull-request)).
- **Split ahead of time.** Split anything bigger than size L (3 days). An epic's features become
  sub-issues when they're planned, not all up front.

## Labels

The allowed labels are in [`.github/label-policy.json`](../../.github/label-policy.json):

- **Two kinds of area.** Most areas name the kind of work (frontend, cms, ci, tooling and the
  rest). The others name a business area of the [architecture model](../architecture/decisions/0026-architecture-model.md)
  (events, news, ai agent access, site pages, directory, contact forms, roadmap, accounts, email
  verification), each set by the labeler from the area's folder under `src/modules/`. An issue can
  carry both kinds; a test fails if an area of the model has no label or rule.
- **Required on every issue:** exactly one type, at least one area, and one priority. The
  `PR Policy` check enforces this for the issue a pull request closes
  ([the gate](issue-and-pr-checks.md#the-pull-request-gate)).
- **The labeler adds areas and markers only,** never a type: the author gives the pull request
  the one type of the issue it closes (`.github/labeler.yml`; a test fails if a rule is named
  after a type).
- **Markers** (optional, with a fixed meaning):
  - `epic`: a parent issue whose sub-issues are the work.
  - `needs grooming`: set by [the issue check](issue-and-pr-checks.md#the-issue-check) while an issue misses something
    the Definition of Ready needs; the check removes it when nothing is missing.
  - `needs owner`: needs the owner's login or money, or his decision on a genuine product
    trade-off, a meaningful cost, a legal or privacy commitment, or a decision established best
    practice can't reasonably resolve. A choice between technically valid approaches isn't one:
    agents decide it and record why ([`AGENTS.md`](../../AGENTS.md#ground-rules)). Each one is in
    the owner-actions epic's checklist; what depends on it is marked **blocked by** it
    ([waits for owner](waits-for-owner.md)).
  - `ready`: the issue meets the [Definition of Ready](#definition-of-ready). Adding it moves the
    card to Ready and removing it parks the card in Backlog ([the board](#the-board)).
  - `scope-creep`: work found while doing another issue. It gets its own issue, linked to the
    original with a `[SCOPE]` comment, and the original PR does not widen.
  - `proposed-close`: an agent thinks the issue is obsolete, or duplicates another idea. It waits
    for the owner; an agent never closes an old idea by itself. (Duplicate bugs are the exception
    set out in the [agent operating model](agent-operating-model.md#4-how-an-issue-moves).)
  - `shared-component`: a "watch out" flag on a PR that changes shared code many pages use (the
    labeler sets it from the changed paths); its reviewer checks every page that uses the code.
    The `watch out` label is the owner's name for the same flag and stays alongside it.
  - `preview`: builds a pull request preview at `pr-<number>.dev.sprechereast.com`, from a weekly
    certificate budget production shares. The AI agent that made a visual change asks the owner and
    adds it once he says yes. Never on a fork or Dependabot pull request.

### Waits for owner

An issue or PR labeled `needs owner` is on hold until the owner answers; silence is never a yes.
The rule, the triage and how to ask are in [waits for owner](waits-for-owner.md).

Priority is the `priority:` label, which the checks read, and the organization's native Priority
field (its Urgent option is not used); the two agree, and the sweep reports any that differ. Size is the
native Effort field: Low is S, Medium is M, High is L
([the board](#the-board)). GitHub's issue types (Bug, Feature, Task) are
optional; the type label stays the required one because the `PR Policy` check reads labels.

## The checks

`PR Policy` fails a pull request, and `Issue Policy` warns on an issue (comment and `needs grooming`),
with one stable ID per broken rule. The rules and IDs are in
[the checks page](issue-and-pr-checks.md#the-pull-request-gate); a pull request fails `PR-GROOMED`
while its issue has `needs grooming`.

## Flow

We dropped sprints: work moves continuously, as in Kanban ([planning model](planning-model.md#flow)).
Pull the next work from Ready by priority when the overlap check passes
([below](#grooming-and-work-in-progress)); finished work shows in the Done column and the "Done last
7 days" view; improvement is the [weekly review](weekly-review.md).

## The board

[GitHub Project #1 "Sprecher East"](https://github.com/orgs/SprecherEast/projects/1), owned by
the `SprecherEast` organization and linked to this repo. It's private to the organization. It was
built on 2026-10-21 from the spec in #90 and moved to the organization after.

| Status      | Means                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------- |
| Backlog     | Captured, not ready yet.                                                                  |
| Ready       | Meets the Definition of Ready (below). Can be pulled.                                     |
| In progress | Work has started (set before the first commit). More than one only with no shared files.  |
| In review   | A PR that closes it is open, even as a draft. Linking the PR moves the issue here.        |
| Done        | Merged: the issue closes and the item moves here on its own. `wrapped` checks any deploy. |

- **Fields:** Status is the board's own. Priority and Effort are the organization's
  issue fields, set on the issue; a view shows them once it includes their columns. Effort is the
  size: Low is S (under half a day), Medium is M (1–2 days), High is L (up to 3 days). Agents no
  longer write the board's older Size field. Plus the built-in Labels, Milestone and Parent issue.
- **Views:** Board, Backlog (everything not Done; each epic expands to its sub-issues), Roadmap
  (grouped by milestone), and Done last 7 days (issues closed as completed, `reason:completed`).
- **Automations:** new issues and PRs from this repo join in Backlog, and a sub-issue joins with its
  parent. Linking a PR moves an issue to In review. Merging its PR, or closing it for any reason
  (also as not planned), moves it to Done. Moving an item to Done by hand doesn't close the issue.
  Closed items are archived after two weeks.
- **Access:** the board belongs to the organization and a cloud session reaches only the
  repository, so an agent changes the issue and the card follows: claiming it (see
  [grooming](#grooming-and-work-in-progress)), the `ready` label says it is groomed, and Priority and Effort are fields on the issue (IDs in
  `.github/issue-fields.json`). Reading the board or changing it directly needs the owner's
  account with the `project` scope: in the web UI, or `gh` on his computer. A write that fails with
  "Resource not accessible by integration" means the session's GitHub access is read-only
  ([start a session](start-a-session.md#check-it-works-on-the-organizations-repository)).
- **The planner app:** a GitHub App owned by the organization reads and changes the board without
  anyone's computer, using a short-lived token made from a key kept only as a repository secret.
  `Planner App Check`, run by hand, proves it can read the board and write to one test issue and its card.
  `Planner Board` runs as the app on a native signal, not on comments. When an event concerns an
  issue, it sets that issue's card, and only that card, to what [the status rule](board-status-rule.md)
  says, keeping the reason in one "Board status" comment on the issue, edited in place; a move to an
  earlier column waits for the owner. It writes the Status field and that comment only. Run by
  hand for one issue, it catches up anything an event missed.
- **The status rule:** [one tested rule](board-status-rule.md) decides every card, in the app's moves
  and in the **report** run, started by hand, which only lists where open cards differ.

## Grooming and work in progress

Summary of the owner's rule (2026-10-31, Claude Code session, text, recorded on #524): groom before
every major change, sorting tasks by effort and priority and moving them into Ready. Once everything is
in Ready, work one task at a time, setting each to In Progress, so the board always shows at a glance
what's being done and what isn't. On 2026-11-04 (voice and text sessions, recorded on #685) he allowed
parallel work when issues don't touch the same files, with no fixed number, and confirmed it on
2026-11-06 (Claude session, text, recorded on #685 and #721); the rule below says how.

- **Groom before every major change:** a new epic or a batch of work. Each issue gets what the
  [Definition of Ready](#definition-of-ready) needs, anything bigger than L is split, and then it
  gets the `ready` label and its card moves to **Ready**.
- **Work in progress has no fixed number.** What limits it is whether issues touch the same
  files (#721). Past
  the first, an issue starts only if its **Files likely touched** don't overlap with those of any
  issue in progress, the two don't both touch the **shared hot spots**, and it isn't blocked by
  any issue in progress. The dispatcher (the chief of staff) runs that check before every claim. When in doubt, wait until one is In review or
  Done. The highest-priority Ready item goes first.
- **Shared hot spots** (this list is the one definition; two issues that each touch any of these
  count as overlapping, even in different lines): anything in `src/platform/` and `src/themes/`;
  the frontend layout, header, navigation and `globals.css`; `src/payload.config.ts`,
  `src/payload-types.ts` and `src/migrations/`; `package.json` and the lockfile; and the process
  files (`AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.github/`, `docs/guidelines/`,
  `docs/roles/`, `docs/process/`).
- **In progress is set when work starts,** before the first commit, so the board shows it. In
  review and Done stay automatic.
- **Claiming the issue moves its card** to In progress, through the planner app (the Access note
  above), from any device: the claim comment names the branch, then the issue is assigned (assigning
  alone is not a start). An agent never moves a card by hand or by comment: it claims the issue
  or sets `ready`. Where that workflow is not running, a session on the owner's computer moves
  the card, and a cloud session says on the issue which card to move.

## The record on the issue

Every step an agent takes leaves a comment, so the issue shows what happened without reading chat.
A comment starts with one of these headers, so a person or a script can find it:

- `### [STEP] <title>`: claimed, started, PR opened, review finished, merged.
- `### [DECISION] <title>`: a choice and why, with the alternatives. Include the date and where
  the owner decided, when he did, as a summary, never his words.
- `### [QUESTION] <title>`: one plain question with options and a recommendation. If only the owner
  can answer, add the `needs owner` label and end with `Owner needed: yes`.
- `### [PUSHBACK] <title>`: why an agent thinks a request is weaker than the standard approach.
- `### [SCOPE] <title>`: new work found; links the new issue, which gets `scope-creep`.

**Claiming.** One dispatcher (the chief of staff, or a person) hands an issue to an agent and does
the steps below in order, so two agents can't win the same one; a worker checks that the claim
names its branch and doesn't claim anything itself. Agents all act through the owner's GitHub login, so the assignee can't
show who holds an issue: the `[STEP]` comment and the **In progress** status do. In order: (1)
check for overlap with whatever is already In progress, after [looking for changes made elsewhere](../../.agents/skills/chief-of-staff/SKILL.md#8-look-for-changes-made-elsewhere); (2) check the issue isn't already
claimed (not In progress, no `[STEP]` claim comment); (3) post a `[STEP]` comment naming the
branch and assign the issue; (4) set **In progress**. Then start.

## Session handoff

A session needs nothing from an earlier chat. **Before a session stops with work unfinished,** it
commits and pushes its branch, then posts a `### [STEP]` comment on its issue: what is done, what
is left, the pull request, anything the next session must know (a decision, a trap, a pending
check), and the branch as ``Branch: `name` `` (the form the status rule reads). **A session that
picks work up reads the latest `[STEP]` comment first,** then the issue, and continues from there.
When the stopping session posted nothing, read the claim or brief, the branch's commits and the
pull request instead, and say on the issue that you did. Workers and the chief of staff follow it
([worker](../roles/worker.md), [chief of staff](../../.agents/skills/chief-of-staff/SKILL.md)).

## Definition of Ready

An issue is **Ready** when it has:

- what and why, in plain language
- acceptance criteria someone else could check
- **Files likely touched** and **Must not touch** filled in (write `None` when there is nothing),
  so overlap with other work can be checked
- a milestone, and an epic only for multi-part work
  ([the rule](../../AGENTS.md#one-issue-one-pull-request)), labels (type, area, priority) and a
  size, the Effort field ([`project-tracking`](../../.agents/skills/project-tracking/SKILL.md) §1a)
- no open blocker: nothing it's **blocked by** is still open
- no `needs owner` label: that work waits for the owner
- no `needs grooming` label: [the issue check](issue-and-pr-checks.md#the-issue-check) found nothing missing

The criteria for each board move, including Ready, are spelled out in the
[grooming playbook](grooming-playbook.md#board-moves-entry-and-exit-criteria).

## Definition of Done

An issue is **Done** when:

- its PR has passed every required check and its independent review, and is merged
  ([`AGENTS.md`](../../AGENTS.md))
- its knowledge note is updated, or the PR declares "no behavior change" and the reviewer agreed
  ([decision 0019](../architecture/decisions/0019-knowledge-layer.md))
- if the merge started a deploy, it succeeded and the changed behavior was checked on the live site
  (the [`wrapped`](../../.agents/skills/wrapped/SKILL.md) skill)
- the issue is closed with a summary of what changed; server changes are recorded on it, without
  secrets.

## Reports

The [weekly review](weekly-review.md) covers what shipped and what went wrong. Milestone progress is
the share of its issues that are closed, shown on the milestone page.

## Delegating work

- An issue is the brief. Its acceptance criteria are the definition of done for whoever picks it
  up, person or agent.
- Before starting, read the issue's epic, milestone, blockers and latest `[STEP]` comment. If it
  isn't Ready, groom it into Ready first or pick another issue. Then set it In progress.
- New work found along the way becomes a new issue at the right level, with a parent. Don't widen
  the current PR to cover it.
