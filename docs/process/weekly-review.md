# Weekly review

The team's retrospective. Work flows continuously ([planning model](planning-model.md#flow)), so
improvement does not wait for the end of a time box: once a week, and whenever the owner asks, the
chief of staff looks back over the last seven days and decides what to change. It is kept apart
from the board and reads GitHub only, so any session can run it and nothing depends on a chat.

A finding is evidence from GitHub, never a recollection or an estimate.

The [outsider review](../../.agents/skills/outsider-review/SKILL.md) is a separate, read-only look
at recent merges, with the power to pause work through the chief of staff; this review does not
have it.

## How to run it

Use `gh api` (REST), which works in cloud sessions
([`project-tracking`](../../.agents/skills/project-tracking/SKILL.md)). Read every page of every
list, and set the window first:

```bash
since=$(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -v-7d +%Y-%m-%dT%H:%M:%SZ)
```

1. **What shipped, by milestone.** Run the closed-issues query in
   [`project-tracking` §5](../../.agents/skills/project-tracking/SKILL.md#5-weekly-report-what-got-done-this-week);
   its output is grouped by milestone, and the same section gives each open milestone's counts.
2. **Checks that failed repeatedly.** Failed runs on pull requests, counted by workflow name, as in
   the [start of a session](../../.agents/skills/chief-of-staff/SKILL.md#1-start-of-session), but
   read every page (`&page=N`) until one comes back short, not only the latest hundred. A
   check that failed again and again is a wall the workers keep hitting: find its cause.
3. **Review findings that came back.** List the pull requests merged in the window:

   ```bash
   gh api --paginate "search/issues?q=repo:{owner}/{repo}+is:pr+is:merged+merged:>=${since%%T*}&per_page=100" -q '.items[].number'
   ```

   Then, for each, read the review (`pulls/<n>/reviews`, `pulls/<n>/comments`, `issues/<n>/comments`) for blockers and the
   kind of finding. The same kind on several pull requests means a rule, a test or a template is
   missing or unclear.

4. **Friction the workers noted.** Read the `### [STEP]` comments on the issues that shipped
   (`issues/<n>/comments`, header match): what failed, what took longer than it should, what
   they would automate ([roles](../roles/README.md#weekly-review-every-role)).
5. **Where the owner had to step in.** Issues that had `needs owner` in the window, and how long
   each waited, and the `[DECISION]` comments that record a decision of his. Read each candidate's
   own events, not the repository's whole event list; the wait is the time from the `labeled` event
   to the next `unlabeled` one (to now, while it is still open). Candidates are the issues updated
   since the window plus every open one labeled `needs owner`, which may have waited untouched:

   ```bash
   for n in $( (gh api --paginate "repos/{owner}/{repo}/issues?state=all&since=$since&per_page=100" -q '.[].number'; \
                gh api --paginate "repos/{owner}/{repo}/issues?labels=needs%20owner&state=open&per_page=100" -q '.[].number') | sort -un); do
     gh api --paginate "repos/{owner}/{repo}/issues/$n/events?per_page=100" \
       -q "[.[] | select(.label.name == \"needs owner\") | \"\\(.event) \\(.created_at)\"] | if length > 0 then \"#$n \\(join(\", \"))\" else empty end"
   done
   ```

   A step that needed him and did not have to is a rule to write or a tool to add.

6. **What to automate next.** A manual step seen in several of the above (a hand move of a card,
   a repeated fix, a repeated question) is the candidate. Prefer a free tool that fails a check by
   itself over agent judgment ([development](../guidelines/development-ui.md#fast-by-default-public-pages-first)).

7. **Instructions gone stale.** Read what the week's merges changed in the first layer, the rules,
   the skills and the role guides, against the code and the checks, as
   [how we write rules](../guidelines/writing-rules.md#review) says: a duplicate or a conflict is
   a finding, filed as an issue.
8. **Skill evals and unused instructions.** Run `npm run skill-evals -- due`: it lists every skill
   whose current files lack a passing trigger run and a task run on record. When it lists any, file or update one
   issue for a worker to run and record them
   ([when evals run](../guidelines/writing-skills.md#when-evals-run)); this review edits no file.
   From `scripts/skill-evals-runs.jsonl`, report the week's runs: skill, model, and new tokens for trigger runs or benchmark tokens for task runs, apart. Then
   count, for each skill, the merged pull request descriptions of the last four weeks that name it;
   a skill or process page with none, or one whose verdict in the
   [instruction audit](instruction-audit.md) no longer holds, is a finding, filed as an issue.

A process change the owner put on trial is checked against this evidence (review results and
problems met later) and revisited when it shows no benefit. The dated decisions in the
[operating model](agent-operating-model.md#the-owners-direction-summary-recorded-on-685-and-721)
mark which changes are on trial, and the report says, for each open trial, what the evidence showed
that week.

## Fixing at the root

How the repeated failures this review finds are fixed at the root, so they stop coming back.
Status: planned ([operating model](agent-operating-model.md#8-what-is-built-and-what-is-next)).

```mermaid
flowchart LR
  A["Capture<br/>outcome label and comment<br/>on every PR"] --> B["Count<br/>weekly, by cause"]
  B --> C["Root cause<br/>first failure in the worst cases"]
  C --> D["Fix at the root<br/>strongest fix that works"]
  D --> E["Verify<br/>did the cause stop coming back"]
  E --> A
```

1. **Capture.** When work is wrapped up the author adds `outcome: clean` or one `fail:` label
   (spec misread, convention, test gap, CI, security, scope creep, process, tooling) and a
   comment: Outcome, Why, Prevention. Planned, with the rest of the loop.
2. **Count and find the root.** Weekly, as a procedure, the chief of staff counts the labels, reads
   the worst cases, notes the **first** failure in each, groups them and fixes the largest group
   ([Husain and Shankar](https://hamel.dev/blog/posts/evals-faq/)). Blameless: fix the system,
   never blame an agent ([Google SRE](https://sre.google/sre-book/postmortem-culture/)).
3. **Fix with the strongest tool that works.** In this order: a test, lint rule or CI check; then
   a hook or permission rule; then a written rule, a skill update or a shared component. A written
   rule alone is context, not enforcement ([Claude Code](https://code.claude.com/docs/en/features-overview)).
   The same mistake twice means a rule; the same procedure a third time means a skill.
4. **Bottlenecks.** The same weekly report shows time in each board column, time waiting for the
   owner, review rounds per PR, slow or flaky checks, and tokens per merged PR. A step that costs
   many hours a week and follows fixed rules becomes automation.
5. **Reinforce what works.** `outcome: clean` PRs are kept as examples. A pattern becomes a skill
   example only after three clean PRs and a with/without test that shows it helps
   ([skill best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)).
   This does not delay reuse: repeated code or UI becomes a shared component at its second use,
   in that same PR ([guard rails](../guidelines/guard-rails.md), rule 1).
6. **Limits.** At most three fix PRs a week. The chief of staff proposes; agents never merge a
   change to their own guardrails, which the owner decides. Measures, read over four weeks or more:
   first-pass clean rate, rework within 14 days, owner corrections per PR, and whether a fixed
   cause comes back.

## What it cannot measure

Say so in the report instead of estimating:

- **Token cost per task.** Skill eval runs record theirs in their run log (step 8); other runs
  are recorded by the [usage ledger](agent-runs.md#token-use-per-run) (`npm run agent-usage`). Work
  done before a ledger existed, or in a tool that does not feed it, is not counted: say so.
- **Who acted.** Agents act through the owner's account, so a person's action and an agent's look
  the same on an issue, except where a record says otherwise
  ([card history](../../.agents/skills/project-tracking/SKILL.md#4-while-working)).
- **Reverts and reopenings by a person,** for the same reason.
- **What the [planning model](planning-model.md#flow) says we do not track** (the Kanban Guide's
  measures); say so in the report instead of improvising a number.
- **A list cut off at a page limit** is a sample, so the report says it is not a total.

## The report

One comment, short enough to read in a minute, with the header `### [STEP] Weekly review`. It is
posted as a comment on the open issue that holds the previous review, or on the issue the owner
names. When none exists, post it on the standing `process` issue filed for this purpose: find it
by its form (a task of type `process`) and its title, "Weekly review", among open issues, and file
it once if absent. It may also be shown in chat, but the GitHub comment is what counts. It holds: what shipped by milestone,
what failed repeatedly, what came back from review, the friction noted, where the owner stepped in,
what each open trial showed, what to automate, the skill evals due and the week's eval cost, and
what could not be measured. Each finding that needs a change becomes an
issue, filed and groomed like any other
([`project-tracking`](../../.agents/skills/project-tracking/SKILL.md) §3); a change to a rule is a
policy change and waits for the owner ([`change-workflow`](../../.agents/skills/change-workflow/SKILL.md#the-path-to-main), step 3).

## When one is due

At the start of a chief of staff session, look for the last review where the report is posted:
issue comments written in the last seven days whose body starts with the header (`since` set as
above).

```bash
gh api --paginate "repos/{owner}/{repo}/issues/comments?since=$since&per_page=100" \
  -q '.[] | select(.body | startswith("### [STEP] Weekly review")) | .html_url'
```

None found means one is due: offer it. A review also runs whenever the owner asks.
