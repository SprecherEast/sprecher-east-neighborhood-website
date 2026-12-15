---
name: change-workflow
description: Mandatory procedure for any code, config or docs change to this repo, from issue to merge. Use when you file an issue, start a change, open or update a pull request, answer its review, check its status, or merge it (and when a change goes through a native stack, a preview or an infra step).
---

# Change workflow

[`AGENTS.md`](../../../AGENTS.md) holds the core rules. This file owns the path to `main`: the five
rules first, then the step-by-step procedure. Commands use the GitHub CLI (`gh`). Without it, do
the same steps in the GitHub web UI.

## The path to `main`

Merging to `main` deploys to production automatically (`.github/workflows/deploy.yml`). So every
change follows these five steps:

1. **Issue first,** created with a form in `.github/ISSUE_TEMPLATE/`, with the problem (or goal) and
   acceptance criteria. Labels, from `.github/label-policy.json` (the forms apply them):
   exactly one **type** (`bug`, `enhancement`, `documentation`, `tech-debt`, `process`), one or
   more **areas** (`frontend`, `cms`, `auth`, `ci`, `infra`, `dependencies`…), and one
   **priority** (`priority: high`, `priority: medium`, `priority: low`). The issue is groomed into
   **Ready** first, and moves to **In progress** when you start (your start note, then the
   assignment), one task at a time, or more when their
   files don't overlap ([how we work](../../../docs/process/project-management.md#grooming-and-work-in-progress)).
2. **Branch and pull request.** Work on a branch, never on `main`; the PR closes one issue
   ([the rule](#one-issue-one-pull-request)) and fills in every section of
   `.github/pull_request_template.md` (**What changed**, **Why**, **How**, **How to test**,
   **Risk & rollback**, **Self-review**, **Knowledge**: did behavior change?).
3. **Review.** Every PR gets an **independent review** by a reviewer that did not write it (a
   separate agent session following [`pr-review`](../pr-review/SKILL.md), or a human),
   posted on the PR and ending with **Ready to merge**, and every review comment is answered and
   resolved. Without Copilot's review agent, a new session reviews each PR (`pr-review` step 0). Changes to the process are policy changes the review calls out explicitly:
   `AGENTS.md`, `.agents/`, `docs/guidelines/`, `docs/roles/`, `.github/`, the Claude Code adapter
   (`CLAUDE.md`, `.claude/`), `docs/knowledge/map.json` (it names the note for a path),
   `scripts/behavior-change.mjs` (the classifier of what the sync check enforces),
   `scripts/ui-change.mjs` (what counts as a UI change), and, in `docs/process/`, how the team works (the flow rules, Ready or
   Done, the levels of work, the board's columns and fields), not wording, links or facts. A policy
   change the owner (Amine) asked for follows the normal path. Agents file issues through his
   account, so the issue or PR records a short summary of what he decided, with the date and where;
   the reviewer checks the change stays within it. A policy change an agent proposes on its own is
   labeled `needs owner` when it's filed, and waits for him.
4. **Everything green.** All required checks pass before merge: `Type-check & Build`, `Prettier`,
   `ESLint`, `Dependency Audit`, `PR Policy` (steps 1–2, and the knowledge note: decision 0019
   §6), `Knowledge sync`, `Agent context` (the session-start token budget, #737),
   `Duplicate code (jscpd)` (a repeated block of 12+ lines, #611), `JavaScript budget` (a public
   page's first-load JavaScript over its budget, #926) and `Skill evals`
   (every skill has evals and a model for its runs, #1716). Never bypass
   a failing or missing check. The deploy waits for the same set, except `PR Policy`, which runs on
   pull requests only, and `Skill evals`, which checks only the agent instructions
   (`.github/scripts/require-checks.sh` holds the deploy's list). In a stack, every PR must be green on its own. Dependabot PRs are exempt from
   the issue and description rules only; they still need green checks and a review, and whoever
   picks one up (usually the ops lead) owns and merges it.
5. **Merge, then CI/CD takes over.** The agent that owns the PR squash-merges it once every required
   check passes on its current head, the review of that head says **Ready to merge**, and no
   conversation is open. A review of an earlier head still counts only when the head changed because
   a PR below it merged (or `main` moved) and the PR's own diff is unchanged; if a PR below changed
   after the review, this PR needs a new review even when its own diff didn't change; it can be
   short, checking it against what changed below. The owner can merge, hold or revert anything, and a visual change with a pull request preview waits for his feedback.
   A PR labeled `needs owner`, or whose issue is, waits for his answer. A stack merges one layer at
   a time from the bottom, waiting for each layer's checks on its rebased head and, if the merge
   started a deploy, for the deploy to succeed (step 6 below). After the merge, the
   linked issue closes with a comment on how it was fixed
   (`.github/workflows/issue-fix-summary.yml`).

### One issue, one pull request

- **A PR closes exactly one issue** (`Closes #N`); bigger work splits into sub-issues.
- **Dependent PRs sit on a native GitHub stack,** so GitHub enforces the order
  ([`stacked-prs`](../stacked-prs/SKILL.md)); independent ones run in parallel.
- **Every issue has a milestone** (Backlog until planned). **An epic is optional,** for multi-part
  work; a lone issue has none. Its sub-issues sit under it.

### How GitHub enforces this

The `main` ruleset requires a pull request, the required checks in step 4
and resolved conversations, and blocks force pushes and deletion.
Agents work through the owner's account, which has admin rights, so until they have their own
GitHub identity (#106) the no-bypass rule rests on every agent merging with `bypass_rules: false`.

## 1. Issue

1. Search first, so you don't open a duplicate: `gh issue list --search "<keywords>"`. Where
   GraphQL is blocked (some cloud sessions), use the REST search in
   [`project-tracking`](../project-tracking/SKILL.md) §3.
2. If there's no issue, create one from an issue form (web UI: **New issue** → pick a form).
   The CLI has no form support, so give it the same sections and labels by hand:

   ```bash
   gh issue create --title "<short problem statement>" \
     --label bug --label cms --label "priority: medium" \
     --body-file issue.md
   ```

   `issue.md` needs these sections: `### Problem`, `### Proposed fix`,
   `### Acceptance criteria`, `### Area`, `### Priority`. The REST form, and how to give the
   issue its epic, milestone and blockers, are in [`project-tracking`](../project-tracking/SKILL.md)
   §3.

3. Labels: exactly one type, at least one area, and one priority. Allowed values are in
   `.github/label-policy.json`.

## 2. Branch

```bash
git checkout main && git pull origin main
git checkout -b agent/<role-tag>/<issue-number>-<short-description>
```

If the change depends on another open PR, branch from that PR's branch instead of `main`, and
follow [`stacked-prs`](../stacked-prs/SKILL.md) from here on.

Role tags: `A-Content`, `B-Research`, `C-Builder`, `D-Community`, `E-Ops`, `F-RD`.
Humans can use `<name>/<issue-number>-<short-description>`.

Before the first commit, post the start note on the issue (a comment that starts `### [STEP]` with
a `Branch:` line naming this branch in backticks), then assign the issue
([`project-tracking`](../project-tracking/SKILL.md#4-while-working) §4). `PR Policy` fails without
the note (`PR-STARTED`) and on a branch outside this pattern (`PR-BRANCH`). A `claude/` branch that
a cloud session's platform assigned passes only because the note names it; where the session can
push a branch of this pattern, it uses one.

Commits:

- Imperative mood ("Add email adapter"), one logical change per commit.
- Reference the issue in the body (`Refs #123`).
- AI-written commits end with a `Co-Authored-By:` line naming the model.
- Never commit secrets.

## 3. Check locally before opening the PR

```bash
npx tsc --noEmit                    # zero errors
npx eslint . --max-warnings=10
npx prettier --check .              # fix with: npx prettier --write <files>
npm run build                       # when code or dependencies changed
npm run docs:generate               # the reference builds from the code (it is not committed, #1594)
```

Then review your own diff with [`self-review`](../self-review/SKILL.md) and fix what it finds.
This is a gate, not a suggestion ([guard rails](../../../docs/guidelines/guard-rails.md), rule 6):
don't open the PR until it has run on the final diff, and run it again after any later push. Write
the result in the PR's **Self-review** section. For
UI changes that includes the [`visual-design-review`](../visual-design-review/SKILL.md): every
affected page at six widths, in light and dark themes.

## 4. Pull request

```bash
git push -u origin <branch>
gh pr create --base main --title "<type>: <summary>" --body-file pr.md
```

**Depends on another open PR?** Then `--base` is that PR's branch, and the PR goes on a native
GitHub stack with it, so GitHub enforces the merge order: [`stacked-prs`](../stacked-prs/SKILL.md),
steps 2 and 3. Never hand over dependent PRs with the merge order written in prose instead.

`pr.md` follows `.github/pull_request_template.md`. Fill in every section; the `PR Policy`
check fails otherwise:

- `Closes #<issue>` — the one issue this PR closes
  ([one issue, one pull request](#one-issue-one-pull-request)).
- **What changed**, **Why**, **How**, **How to test** (numbered steps someone else can
  follow), **Risk & rollback**, **Self-review** (one line each for reuse, quality, efficiency,
  guidelines and visual), **Knowledge** (`Behavior change: yes` and which note, page or doc now says so,
  or `Behavior change: none` and why in 20+ characters; what counts:
  [0019 §6](../../../docs/architecture/decisions/0019-knowledge-layer.md). A reason that is
  hidden markup or a stock phrase is a Blocker in the review)

Open it as a draft (`--draft`) while work is incomplete.

**Pull request preview.** A pull request that changes how pages look can have a pull request
preview, a copy of the site at its own address
([`ops/previews.md`](../../../ops/previews.md#the-workflow-1075)). It is built only when the pull
request carries the `preview` label, which you add once the owner says yes to one for this change
(a certificate from a weekly budget is spent on each). Docs and tooling-only changes get none.

- **A change to how pages look:** ask the owner in the chat whether he wants a pull request
  preview; on yes, add the label. After each push, wait for the comment the workflow keeps on the
  pull request, and check it names the current head commit. Then post the link in the chat with a
  one-line description of what to look at, and wait for his feedback before merging.
- **Any other change:** the link is optional.
- **No pull request preview** (a fork, docs or tooling only, no label, the cap reached, a failed
  build): say which in the chat instead. A removed or failed one is never a reason to skip the
  checks.
- Sign-in on a pull request preview: [`preview-sign-in`](../../../docs/process/preview-sign-in.md).

## 5. Review and checks

1. **Get an independent review.** Start a separate reviewer (a different agent session or a
   human) on [`pr-review`](../pr-review/SKILL.md). The author never reviews their own PR.
2. **Wait for CI without pushing.** Every push restarts the checks. Check roughly once a minute:

   ```bash
   gh pr checks <number> --watch
   gh pr view <number> --comments
   ```

   If the checks haven't finished after 15 minutes, stop and alert the owner.

3. **Act on the results:**
   - Check failed → fix, push, then wait again.
   - Review comments → fix or explain. Reply on each thread saying what you did, then
     resolve it. Never leave a conversation unresolved.
4. **Ready:** every required check passes on the current head, and a review says **Ready to merge**
   for that head (its `commit_id`) or for an earlier head that still counts
   (step 5 of the path to `main`). Every finding is addressed and every conversation
   resolved. To check that the PR's own diff is unchanged since the review, run
   `git range-diff <old base>..<reviewed head> <new base>..<current head>`; it should show only `=`
   lines. Unless the PR waits for the owner (an issue or PR labeled `needs owner`, or a policy
   change he didn't ask for, step 3 of the path to `main`), note the head SHA and go to step 6. If it waits
   for him, label the PR `needs owner`, ask him one plain question, and stop
   ([waits for owner](../../../docs/process/waits-for-owner.md)).
   A change to how pages look that has a pull request preview also waits for the owner's feedback
   on it (step 4); with no `preview` label there is none, and nothing waits; apply what he asks, or record why not, before you go on.
   Also re-read the description's `End-to-end exemption:` line: if it is not `none`, it must be the
   one the review checked, because editing a description moves neither the head nor the checks.
5. **A PR below yours changed** (stacked PRs): rebase yours onto it and push, as in
   [`stacked-prs`](../stacked-prs/SKILL.md) step 4.

## 6. Merge and deploy

Merge with GitHub's asynchronous merge API, which is the only one that merges stacked PRs. It
keeps every rule enforced (`bypass_rules=false`). Pass the head SHA you noted in step 5.4, so
GitHub refuses if anything was pushed after the checks and the review:

```bash
H='X-GitHub-Api-Version: 2026-03-10'
sha=<head SHA noted in step 5.4>
gh api -X PUT repos/{owner}/{repo}/pulls/<number>/merge-async -H "$H" \
  -f merge_method=squash -f merge_action=direct_merge -F bypass_rules=false -f sha="$sha"
# 202: the answer has details.uuid. Poll until status is merged or failed:
gh api repos/{owner}/{repo}/pulls/<number>/merge-async/<uuid> -H "$H"
```

A `409` means a merge of this PR is already running: poll it instead of starting another. A
`200` means it was already merged.

- Never merge with `--admin`, `bypass_rules=true` or any other bypass. If GitHub refuses, read its
  message and fix the cause. If the head moved since step 5.4, go back to step 5.4: the new head
  needs green checks and a review that counts before you merge it.
- **A stack merges one layer at a time, from the bottom.** Merge the lowest open layer. GitHub
  then retargets the next layer to `main` and rebases it. Wait for that layer's checks on its new
  head, and, if the previous merge started a deploy, for it to succeed, before merging it.
- The merge's CI run deploys it, in its `Deploy / …` jobs, once the required checks pass
  (docs-only changes don't deploy; [`wrapped`](../wrapped/SKILL.md) step 2 says where to look).
  Then run
  [`wrapped`](../wrapped/SKILL.md): verify the merge, read the deploy's annotations, check the
  site (`https://sprechereast.com`) and the behavior that changed, and report.
- A failed deploy is fixed or reverted through a new PR, never on the server.
- A redeploy by hand is allowed within the limits in [`wrapped`](../wrapped/SKILL.md) step 2.
- Once the pull request is merged, its pull request preview is removed; `wrapped` confirms it.
- The issue closes automatically. `issue-fix-summary.yml` comments on it with how it was fixed.

## Server or dashboard changes (`infra`)

For `.env.local`, Caddy, PM2, DNS, Mailgun, Porkbun, or Hostinger changes:

1. Open an issue labeled `infra` with the planned change, the reason, and the rollback.
2. Make the change. Back up any file first (`cp file file.bak-YYYYMMDD`).
3. Comment on the issue with what you changed. Never include secret values.

Code is never edited on the server. Code changes always go through steps 1–6.

Server configuration is not code, but it is still tracked. `.env.local`, the Caddy config, PM2,
DNS records and third-party dashboards (Mailgun, Porkbun, Hostinger) live only on the servers.
Before changing any of them, open an `infra` issue saying what will change, why, and how to roll it
back; afterwards, comment what actually changed. Never put secret values in the issue.
