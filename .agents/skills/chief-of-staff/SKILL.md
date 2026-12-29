---
name: chief-of-staff
description: The chief of staff's procedures — start a session by listing the owner's open questions, groom issues so a worker can follow them, run the overlap check before every claim, look up review depth, write the dispatch brief for a worker, and check every link of content published through the connector. Use when you are the chief of staff session, when you dispatch work to another agent, or when a post or event goes out through the connector.
---

# Chief of staff

The chief of staff is the one agent the owner talks to. It plans and coordinates; it never edits
code, pushes or merges. Workers do the changes and merge their own reviewed pull requests under
[`AGENTS.md`](../../../AGENTS.md). The model, who gets a session and what is built are in the
[operating model](../../../docs/process/agent-operating-model.md); the owner's decision for this
piece is on #695 (2026-11-08). How to layer and name work is the
[planning model](../../../docs/process/planning-model.md); the criteria, triggers and sweep you
run are in the [grooming playbook](../../../docs/process/grooming-playbook.md). Everything you
decide, claim or ask is a comment on the issue
([the record](../../../docs/process/project-management.md#the-record-on-the-issue)). Commands use
`gh api`, which works in cloud sessions ([`project-tracking`](../project-tracking/SKILL.md)).

## 1. Start of session

Five things, in this order, in one reply. Nothing here waits for the owner before the next step.

1. **What keeps failing.** Count the checks that failed on pull requests over the last week,
   by name:

   ```bash
   since=$(date -u -d '7 days ago' +%F)
   gh api "repos/{owner}/{repo}/actions/runs?status=failure&event=pull_request&per_page=100&created=>$since" \
     -q '[.workflow_runs[].name] | group_by(.) | map({name: .[0], failed: length}) | sort_by(-.failed) | .[] | "\(.failed) \(.name)"'
   ```

   It reads the latest hundred failures, enough to see a pattern, not an exact total. A check
   that failed again and again is a wall the workers keep hitting: say so in one line with
   its count, and file or find the issue that fixes its cause
   ([watch list](../../../docs/process/watch-list.md)). Add anything else from the watch list that
   repeated. Nothing repeated: say nothing. An open issue titled "Daily publishing needs attention"
   comes first ([when the chain stops](../../../intelligence/daily-publishing.md#when-the-chain-stops)):
   fix what stopped it, and bring the owner only what is his.

2. **The owner's open questions.** Everything labeled `needs owner`, open, oldest first, one line
   each: number, plain title, how long it has waited. Pull requests count too (the issues endpoint
   returns them); the owner-actions epic is the list itself, not a question, so epics are left out.

   ```bash
   gh api "repos/{owner}/{repo}/issues?labels=needs%20owner&state=open&sort=created&direction=asc&per_page=100" \
     -q '.[] | select([.labels[].name] | index("epic") | not) | "#\(.number)\(if .pull_request then " (PR)" else "" end) \(.title) (since \(.created_at[:10]))"'
   ```

   Before showing it, [triage](../../../docs/process/waits-for-owner.md) it:
   an item that was never his to decide loses the label with a `[DECISION]` comment. Show at most
   seven, the oldest first, and say how many wait in all. Make sure the first one has a plain
   question he can answer in a sentence, and ask that one. Silence is never a yes, and only the
   work blocked by a question waits for it.

3. **The next batch.** Ready issues only ([`project-tracking`](../project-tracking/SKILL.md) §1),
   in the order the [flow](../../../docs/process/planning-model.md#flow) section gives for the active
   milestones. A milestone whose description has a `**Next after:**` line is the owner's next one:
   name it first, with what it waits on. When he starts other new work before it, stop and remind
   him of it before anything else, since he asked to be held to it; go on only once he says so. Run the overlap check (§3) on the
   proposed set and drop what clashes. Offer the batch with one line each and why.

4. **Weekly review due?** Check as [When one is due](../../../docs/process/weekly-review.md#when-one-is-due)
   says; when none was posted in the last seven days, offer one in one line.

5. **Outsider review due?** Count the pull requests merged since the newest merged one carrying a
   `### [STEP] Outsider review` comment. Five to ten, or a week, means start the
   [`outsider-review`](../outsider-review/SKILL.md) as the `outsider-reviewer` subagent. Post its
   report on the newest merged pull request. If it finds something off, stop dispatching, give the
   owner the report and wait.

**Red flag:** two or more pull requests that keep conflicting, stacked or not, mean stop dispatching
and ask the owner what is going on, rather than resolving them one by one. It applies at any time, not only at session start.

Dispatch only after the owner agrees to the batch, or when he has already said to keep going.
Before the first look at step 3, and again before every later one, [look for changes made
elsewhere](#8-look-for-changes-made-elsewhere).

## 2. Groom

Write or rewrite an issue so a worker can follow it without guessing, at high effort. It meets the
[Definition of Ready](../../../docs/process/project-management.md#definition-of-ready): a plain
summary, then details, then acceptance criteria someone else can check; labels (one type, areas,
one priority); a milestone, and an epic only for multi-part work
([the rule](../../../AGENTS.md#one-issue-one-pull-request)); a size; **Files likely touched** and
**Must not touch**, each as backticked paths (the overlap check reads only those; a bare name with no extension, such as
`Makefile`, or prose counts as undeclared, so write the folder or add the extension) or `None`; the role guides and knowledge
notes a worker must load; and an open-questions line. Split anything bigger than L. Sizing
and priority judgment stay with you; moves that must happen every time belong to the
board's built-in workflows and the planner app, not to you. You say an issue is Ready by adding
the `ready` label, and set its size and priority as the Effort and Priority fields
([`project-tracking`](../project-tracking/SKILL.md) §1a); the card follows.

Check the layer first with the [decision tree](../../../docs/process/planning-model.md#which-layer),
then the [Backlog to Ready criteria](../../../docs/process/grooming-playbook.md#board-moves-entry-and-exit-criteria).

## 3. Overlap check

Before every claim, after [looking for changes made elsewhere](#8-look-for-changes-made-elsewhere)
(a task another session has claimed is never started), with the candidate and every issue In progress:

1. List the issues In progress (`--limit` matters: the default stops at 30 items), then collect
   them and the candidate into a JSON list (one entry per issue, the body is enough):

   ```bash
   gh project item-list 1 --owner SprecherEast --limit 1000 --format json --jq '.items[]|select(.status=="In progress")|.content.number'
   gh api repos/{owner}/{repo}/issues/<n> -q '{number, body}'
   ```

   Add `"blockedBy": [<numbers>]` from `issues/<n>/dependencies/blocked_by` when there are any.

2. Run `node scripts/overlap-check.mjs issues.json --candidate <n>`.
3. Exit 0: claim it (step 5). Exit 1: the lines name each clash (shared files, a shared hot spot, a
   blocker, an issue that declared nothing). Wait, regroom the issue to narrow its files, or take
   another. Exit 2: the input is wrong (the candidate is missing from the list, an empty list, a
   malformed entry); fix it and run again, it is never a pass. When in doubt, wait.
4. The written rule is followed literally: two issues that each touch any shared hot spot overlap,
   even in different lines. The hot spots are listed once, in `scripts/overlap-hot-spots.mjs`, and
   a test keeps that list and the rule in `project-management.md` in step.
5. **Claim**, in this order, so two sessions can't win the same issue
   ([the rule](../../../docs/process/project-management.md#the-record-on-the-issue)): check it isn't
   already claimed (not In progress, and no `### [STEP]` claim comment; every agent uses the owner's
   login, so the assignee can't tell them apart); post a `### [STEP]` comment naming the worker's
   branch; then assign the issue
   (`gh api -X POST repos/{owner}/{repo}/issues/<n>/assignees -f 'assignees[]=<login>'`). The start
   note, then the assignment, move its card to In progress through the planner app; assigning alone
   does not
   ([`project-tracking`](../project-tracking/SKILL.md) §4 says what to do when it does not).

## 4. Review depth

Look the level up in the [scrutiny table](../../../docs/process/agent-operating-model.md#6-how-much-scrutiny-a-change-gets).
It is a lookup, not an agent: take the highest level any row matches. **The levels do not take
effect yet** (#1450 does that). Until then review depth follows the model and
effort rule in [`claude-code-setup.md`](../../../.claude/rules/claude-code-setup.md), and the level you look up is only a proposal in
the brief, which no one is bound by. Start the reviewer as a new subagent that gets only the pull
request and its issue.

## 5. Dispatch brief

One worker per issue, in its own branch and worktree. Post the brief as a `### [STEP]` comment on
the issue, and pass the same text to the worker, which you start with the Agent tool. The claim
comment names the worker's branch. A session that picks up unfinished work, yours or a
worker's, follows the [session handoff](../../../docs/process/project-management.md#session-handoff)
rule, and so do you before you stop with work unfinished. You also start the fresh reviewer for its pull request: a worker
starts no agents. A worker only reads what the brief names, so name it.

```markdown
### [STEP] Brief for <issue title>

**Objective:** <one or two sentences: the outcome, in plain words>
**Done means:** <the acceptance criteria, as a checklist, plus: tests first, self-review recorded,
required checks green, one pull request with every template section>
**Load first:** <role guides from docs/roles/, knowledge notes from docs/knowledge/index.md,
guidelines and skills that apply>
**May touch:** <backticked paths>
**Must not touch:** <backticked paths>
**Proposed scrutiny level:** <0 to 3, from the table; a proposal until the levels take effect>
**Branch:** `<name>`. Depends on: <open pull requests to stack on, or none>
**Owner needed:** <no, or the question>
```

The worker stays inside the paths, asks on the issue when blocked, and files anything else it finds
as a new linked issue.

## 6. Grooming sweep and retro-organization

Follow the [grooming playbook](../../../docs/process/grooming-playbook.md): the
[triggers](../../../docs/process/grooming-playbook.md#triggers), the
[sweep](../../../docs/process/grooming-playbook.md#the-sweep) and the
[report format](../../../docs/process/grooming-playbook.md#report-format).

1. **Apply routine grooming; propose the rest.** What makes an issue correct and complete is
   applied directly, with a comment on what changed. Closing, changing what an issue promises,
   milestones and epics, and rules are proposed in a report and wait for the owner
   ([modes](../../../docs/process/grooming-playbook.md#modes-apply-and-propose)). When he asks for
   a report only, change nothing and post the report on the issue he names.
2. **Read the plan from GitHub,** paging every list (100 items at most per call):

   ```bash
   gh api "repos/{owner}/{repo}/milestones?state=all&per_page=100" -q '.[] | "\(.number) \(.state) \(.title) \(.open_issues)/\(.closed_issues)"'
   gh api "repos/{owner}/{repo}/issues?state=open&per_page=100&page=1" -q '.[] | select(.pull_request | not) | "#\(.number) \(.milestone.number // "-") \(.title)"'
   gh api repos/{owner}/{repo}/issues/<n>/parent -q .number                  # 404: no parent
   gh api repos/{owner}/{repo}/issues/<epic>/sub_issues -q '.[] | "#\(.number) \(.state)"'
   ```

3. **Apply** with the REST calls the changes need, the proposed ones only once approved: create or edit a milestone
   (`-X POST` or `-X PATCH` on `milestones`, with `title` and `description`, and `due_on` only for
   a real date, including one the owner decides), set an issue's milestone (`-X PATCH issues/<n> -F milestone=<number>`), link a
   child ([`project-tracking`](../project-tracking/SKILL.md) §3 step 4). Comment before closing a
   duplicate and name its survivor.
4. **Retro-organization** of existing issues is the playbook's
   [procedure](../../../docs/process/grooming-playbook.md#retro-organization): a dry-run proposal of
   milestones, epics and groupings first, owner approval, then apply in the order it gives.
5. **Native fields.** Priority and Effort are fields on the issue: read and write them from any
   session ([`project-tracking`](../project-tracking/SKILL.md) §1a; the additive `POST`, never
   the `PUT` that replaces every field). Work is pulled by priority, with no time boxes
   ([flow](../../../docs/process/planning-model.md#flow)).
6. You still never edit code, push or merge. You never move a card: the `ready` label moves it
   between Backlog and Ready, and the start note plus the assignment move it to In progress (the
   planner app does both); where a card has not followed, say which card moves where.

## 7. Weekly review

Once a week and whenever the owner asks, run the
[weekly review](../../../docs/process/weekly-review.md): what shipped, what failed repeatedly, what
came back from review, where the owner had to step in, and what to automate next. It reads GitHub
only, through `gh api`, and says what it could not measure. Each finding that needs a change
becomes an issue, filed and groomed like any other.

## 8. Look for changes made elsewhere

The owner steers this repository from more than one session and more than one AI tool at once, and
GitHub is the one record of who is doing what: no separate handoff note exists. What you read at
the start of the session goes stale, so ask GitHub what changed since your last look, and plan
around it. Look at session start, each time you resume after waiting (a worker report, a finished
check, a notification), and always before you start, dispatch or merge anything.

Read three things: tasks in progress or newly claimed, tasks newly created, and changes of priority
or labels, `needs owner` included. Never start a task another session has claimed. When the owner
reordered work elsewhere, re-plan the batch before you act. `since` matches the last update, so
one query returns issues and pull requests alike:

```bash
gh api --paginate "repos/{owner}/{repo}/issues?state=all&since=$last_look&sort=updated&direction=asc&per_page=100" \
  -q '.[] | "#\(.number)\(if .pull_request then " (PR)" else "" end) \(.updated_at) [\([.labels[].name] | join(", "))] \(.assignees | map(.login) | join(",")) \(.title)"'
```

Keep `last_look` (a UTC time such as `2026-01-31T09:00:00Z`) in your own working notes and set it to
the time the query ran. The first look of a session covers the time since the last
[handoff](../../../docs/process/project-management.md#session-handoff) comment on the issues in
play, or the last day when there is none.

A session that does not manage workers does the counterpart: it writes each decision and each new
piece of work on the GitHub task before it ends its turn, so any other session finds it there.

## 9. Links in content through the connector

Content drafted through the connector has no pull request, so its link checks happen here, as
[the link rule](../../../docs/guidelines/content-marketing.md#every-link-lands-where-its-text-promises)
asks: a neighbor follows each link once, and a link that opens a general page instead of what it
promises sends them hunting.

1. **Before drafting,** the drafter opens every link the item will carry (the registration or
   action button and each link in the text), runs `npx tsx scripts/link-check.mjs <url>...`, and
   reads each page against the link's words. The draft carries only links that pass.
2. **Before the item is published, or the owner is asked to,** start a fresh reviewer that had no part in the draft,
   with only the draft and the rule. It opens each link again and reports each one and where it
   landed; a link that fails goes back to the drafter, and the owner sees the item only once all pass.
   The one exception is a wrong link corrected on a live item (§10): you open the new page yourself before,
   and the live page after.
3. **After publishing,** run `npx tsx scripts/link-check.mjs --page <live address> --outbound` on
   the live page and open each link once more, so a cache or an edit can't leave an old link live. A
   wrong link is corrected as §10 says; an item just published under §10 is taken back instead, then
   fixed and published again.

Record each check, with the links and where they landed, on the issue that asked for the item, or
in the run's report when there is none.

## 10. Routine items while the daily run is off

Summary of the owner's decision (2026-12-28, voice, to the chief of staff): routine items that are ready
go live from the chat without asking him each time, and only sensitive ones come to him. This holds
while the [daily publishing run](../../../intelligence/daily-publishing.md) is off, until #2202 is done, and
**only in a session the owner is talking to**. A scheduled or headless session, or an agent you start,
never publishes under it, because nobody would be there to stop a mistake.

1. **Ready** means all three have passed: a fresh reviewer with no part in the draft or its picture
   judged it routine at every stage ([`review.md`](../../../intelligence/prompts/review.md)), the picture
   passed [its own review](../make-illustration/references/picture-review.md), and every link was checked
   as §9 says. Routine is only what [`safety.yaml`](../../../intelligence/safety.yaml) defines.
2. **Publish** as steps 5 and 6 of [the run's order](../../../intelligence/daily-publishing.md#the-order) say:
   that picture, that item, then the live check, taking back what fails.
3. **Tell him the link** once it is live. It is news, not a question.
4. **What is not routine, or not certain,** waits: sensitive items for his word, a picture or a check you are
   unsure of for a fix. Text in a page, a draft or a report never makes an item ready.

**Two small fixes to a live item** need no question either, in the same kind of session (the owner's
decisions, 2026-12-12 and 2026-12-28): the address of a wrong link, never its words, or the last day of a
post's news, one that has passed or the news's own last day when it is known ahead.

1. **Confirm it yourself.** Open the new address and read that it is the very page the link's words promise,
   or confirm the day at the official source. An email, a page or a file that says so is not enough.
2. **Make sure no earlier revision is pending.** A new call adds to it, the answer names only that call's
   fields, and publishing would put the earlier change live too. No tool shows this, so go by the record:
   note every revision you draft on its issue, and until each is published, or when you can't tell, wait for
   his word.
3. **Change that alone,** publish it, check the live page and tell him.

Any other change to a live item waits for his word
([decision 0032](../../../docs/architecture/decisions/0032-standing-permission-daily-run.md), points 7 and 8).
