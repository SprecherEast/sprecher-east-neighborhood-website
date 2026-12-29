---
name: pr-review
description: Independent review of a pull request before it merges — checks the linked issue, PR description, scope, correctness, security and CI, then posts findings by severity. Use when you are asked to review a PR, start a fresh reviewer for one, or check whether a review still counts; never review a PR you authored.
---

# PR review

You are the independent reviewer required by [`change-workflow`](../change-workflow/SKILL.md#the-path-to-main), step 3.
Review the change as someone who didn't write it. If you wrote any part of this PR, stop and
say so.

## 0. When Copilot's review agent can't review

If GitHub Copilot's review agent is out of credit, blocked or down, the PR still gets its
independent review, and every time (the owner's rule, 2026-11-06, Claude in Chrome side panel,
recorded on #779).

**How to tell** (the owner asked for a reliable check, #779 and #800). Judge by what happens, not by
what Copilot says. Request Copilot's review when the PR leaves draft, then wait. Copilot is available
only if a Copilot review exists on the PR's **current head** by the end of the wait (read
`gh api repos/{owner}/{repo}/pulls/<n>/reviews`; a wait of about ten minutes is enough). No review on
the current head after the wait means Copilot is out, whatever any message says or doesn't say.

- **Messages and usage are secondary evidence.** A comment saying Copilot couldn't review, or
  GitHub's premium-request usage report, may explain why. Neither overrides the outcome: a "can't
  review" message with no review is out, and silence with no review is out too. GitHub documents no
  such message, so never depend on its wording. The usage report has no remaining-allowance field
  and needs a token with the Plan user permission, which cloud sessions don't have.
- **A review with comments or an approval assessment is a real review.** Answer it as usual. If
  you can't tell whether one arrived, count Copilot as out.
- **Once out, stop waiting.** Later PRs in the same session go straight to the fallback below, and
  Copilot is requested again now and then, so a return is noticed rather than assumed away.
- **Record on the PR** which outcome decided it.

What to do then:

- **Start a new session for each PR.** Never the session that wrote the PR, and never one that already reviewed
  a different PR. Give it the largest context available, so the whole diff and the guidelines fit;
  the model and effort for the fallback reviewer are in the tool's adapter
  ([`claude-code-setup.md`](../../../.claude/rules/claude-code-setup.md), models and effort).
- **Run this whole skill.** It is the full review, not a skim: the process checks, the guard rails
  (2b), behavior changes (2c) and the change itself (3), against every guideline the diff touches.
- **Post it on the PR's current head** as step 4 says, and say in its first line that Copilot's
  review agent wasn't available and a fallback session reviewed it.
- A PR that raises the scrutiny level keeps its stronger reviewer rule, which the same adapter note
  states.

## 1. Gather context

```bash
gh pr view <number> --json title,body,author,labels,files,closingIssuesReferences   # body is raw Markdown: read it as written
gh pr diff <number>
gh issue view <linked-issue-number>
gh pr checks <number>
gh api "repos/{owner}/{repo}/stacks?pull_request=<number>" -H 'X-GitHub-Api-Version: 2026-03-10'
```

`gh pr` and `gh issue` subcommands use GraphQL, which some sandboxes block (cloud sessions). Use the
REST forms there, as [`project-tracking`](../project-tracking/SKILL.md) does:

```bash
gh api repos/{owner}/{repo}/pulls/<number> -q '{title, body, user: .user.login, labels: [.labels[].name], head: .head.sha}'
gh api repos/{owner}/{repo}/pulls/<number>/files --jq '.[].filename'   # add &page=N past 100 files
gh api repos/{owner}/{repo}/pulls/<number> -H 'Accept: application/vnd.github.diff'
gh api repos/{owner}/{repo}/issues/<linked-issue-number> -q '{title, body, labels: [.labels[].name]}'
gh api repos/{owner}/{repo}/commits/<head sha>/check-runs -q '.check_runs[] | "\(.name) \(.conclusion // .status)"'
```

**Look up the references for each changed path.** You work from the diff and may never open a
source file, so no path rule loads by itself. For every changed path, run
`npm run agent-context -- --for <file>` (or read the load map in
[`docs/guidelines/README.md`](../../../docs/guidelines/README.md)) and read what it lists: the
guidelines, notes and project facts for that area. For the security checks in step 3, read the
topic file that matches the change: [access control and sign-in](../../../docs/guidelines/security-access.md),
[dependencies](../../../docs/guidelines/security-dependencies.md), [the server](../../../docs/guidelines/security-server.md),
[pull request previews](../../../docs/guidelines/security-previews.md), or
[agents and the rules that bind them](../../../docs/guidelines/security-agents.md); the
[index](../../../docs/guidelines/security.md) covers packages, input and secrets.

## 2. Check the process (blockers if missing)

- [ ] The PR links an issue with a closing keyword. The issue describes the problem and has a
      type, an area, and a priority label.
- [ ] Every PR template section is filled in: What changed, Why, How, How to test,
      Risk & rollback, Knowledge.
- [ ] The diff matches the issue. No unrelated changes slipped in.
- [ ] The test steps are concrete enough for someone else to follow.
- [ ] **Dependent PRs are stacked.** If this PR needs another open PR, both are on a native
      GitHub stack ([`stacked-prs`](../stacked-prs/SKILL.md)): the base is the branch of the PR
      below, the description starts with the stack line, and nothing outside the stack is
      needed. A merge order written only in prose is a **Blocker**.
- [ ] **Policy changes are flagged.** If the diff touches anything that
      [`change-workflow`](../change-workflow/SKILL.md#the-path-to-main) (step 3) calls a policy
      change, list each such change under
      **Policy changes** in the review. Then check the owner asked for it. Agents file issues
      through his account, so an issue alone isn't proof: the issue or PR must record a short
      summary of what he decided, with the date and where he decided it. Check the change stays
      within that summary. If there is no summary, or the change goes beyond it, the verdict is
      **Waits for owner**. A PR can
      change the checks that run on itself, so read workflow changes carefully.

## 2b. Check the guard rails (blockers)

Read [`docs/guidelines/guard-rails.md`](../../../docs/guidelines/guard-rails.md). Check the diff
against each of rules 1–6 (rule 9 is step 2c), and the PR's **Self-review** section against the diff:

- [ ] **Reuse:** no copied logic, markup, class strings or constants; a number two files must agree
      on has one definition. Search the repo for what the diff adds.
- [ ] **UI kit:** no raw `<a>`, `<button>`, `<input>`, `<select>`, `<textarea>`, `<img>`, inline SVG
      or `<details>` outside the kit; no theme literals; shared components used, configured or
      split as [the rule](../../../docs/guidelines/components-and-content.md#shared-components-use-configure-or-split)
      says.
- [ ] **Architecture:** code in its business area and layer; no area importing another.
- [ ] **No unexplained connection to remove:** the diff adds no import, call or field that a
      [dependency rule](../../../docs/architecture/decisions/0026-architecture-model.md#2-dependency-rules) forbids, or the PR says, with the rule id, why
      this one is allowed. Lint sees only the enforced rules: run `npm run knowledge:map` and compare
      the `findings` for the changed files with the same run on `main` (only ones `main` lacks are new), as [`write-code`](../write-code/SKILL.md#3-follow-the-dependency-rules)
      §3 says. A new one with no reason breaches the architecture guard rail.
- [ ] **Tests first:** new rules, guards, mappers and components have tests; a bug fix has its
      reproducing test.
- [ ] **Self-review:** present, specific for each item, and true of the diff.

Any breach is a **Blocker**. Never grade one as Minor, never accept it, never leave it to a
follow-up issue. A Self-review that claims what the diff doesn't show is a Blocker too.

## 2c. Check for behavior changes (every review, blockers)

Run this on every PR, also when the description says nothing changed. Definition of a behavior
change: [decision 0019](../../../docs/architecture/decisions/0019-knowledge-layer.md) §6.

1. List every behavior change in the diff: what a visitor, an editor or an agent would now see or
   get differently. Read the code, not the PR title. No change: say so in the review.
2. For each, find the sentence that now describes it: in the note the
   [map](../../../docs/knowledge/map.json) names for the changed path, or in the generated page in
   `docs/reference/`. For a path the map doesn't list, in the doc that describes it (a guideline,
   the setup notes, a skill). The check covers the whole repository (#770), so this applies to
   scripts, workflows, config and `ops/` too. Quote it in the review. Also judge what the check
   skipped (comment-only, formatting-only, tests, lockfile patches): a "formatting" diff that
   moves logic is a **Blocker**. A change with no matching sentence is a
   **Blocker**. Code the map lists no note for follows the
   [no-mapped-note rule](../../../docs/guidelines/development-docs.md#documentation-follows-behavior):
   the doc that describes it must change, or the declaration must be true; `Knowledge sync` accepts
   any changed doc, so judge that it is the relevant one. A new shared component without its note
   is a **Blocker** ([the component rule](../../../docs/ui/component-set.md#rules-every-component-follows)).
3. Read the Knowledge section in the raw description (`gh pr view --json body`), not the rendered
   page. `Behavior change: none` needs a true reason as written. A reason hidden from readers (a
   Markdown link-reference comment such as `[//]: # (…)`, an HTML comment), a stock phrase, or a
   claim the diff contradicts is a **Blocker**. `yes` with no change to the note or doc that describes it is a **Blocker**.
4. A change to `docs/knowledge/map.json` is a behavior-change surface and a policy change: list it
   under **Policy changes**. Check every entry it adds points to a note that exists, and every
   entry it drops or narrows has a stated reason. Otherwise **Blocker**.
5. Run `npm run docs:generate` for a change to a content type, to read its page. It is built, not committed: it never appears in the diff, so the note or declaration is what the diff must show.

## 2d. Check the browser tests (UI changes)

The browser tests run on a UI change by themselves and report as `End-to-end tests`
([`development-ui.md`](../../../docs/guidelines/development-ui.md#visual-qa-is-mandatory-for-uiux-changes)); read
the `End-to-end gate` job's log for the decision and the files that counted.

1. **Exemption.** If the description holds `End-to-end exemption: <reason>` (anything but `none` or
   `run`), the reason must be true of the diff: no markup, class, style, theme or layout change a
   browser could show differently (for a flow trigger: the change cannot alter what the account,
   contact or verification flows do or show). A reason that is a stock phrase, or contradicted by the diff, is a
   **Blocker**. Record in the review that you checked it, and quote the line. Editing a description
   neither moves the head nor starts CI, so the merging agent re-reads the line before merging
   (`change-workflow` step 5.4) and confirms it is the one that was reviewed.
2. **Misses.** If the diff changes how a page looks and the gate did not fire (a path it doesn't
   cover), say so under **Misses** and ask for `End-to-end exemption: run`. You may add cases that
   require the tests, never remove one.
3. **Alarms.** If the gate fired and nothing visual changed, say **false alarm** in the review. These
   verdicts are what measures the gate (#882).
4. A PR that touches the gate itself (`scripts/ui-change.mjs`, `.github/scripts/e2e-gate.mjs`,
   `.github/scripts/e2e-verdict.mjs`, the end-to-end jobs in `ci.yml`) is a policy change: list it under **Policy changes**.

## 3. Check the change

- **Correctness:** does it do what the issue asks? Look for edge cases, error handling,
  failure modes, and behavior when configuration is missing (local dev, CI).
- **Security:** no secrets or real personal data in the diff. Walk the change through each of
  these and note which apply:
  - Authentication and access rules: who can read or write, per operation, is unchanged or
    intentionally changed, on Payload collections, endpoints and routes alike.
  - Input is validated at every boundary (forms, query strings, uploads, webhooks, API bodies),
    and output built from user content is escaped or sanitized, never trusted as markup.
  - Secrets and personal data stay out of code, logs, error messages, fixtures and client bundles.
  - A new or upgraded dependency is established and maintained, and `Dependency Audit` stays green.
  - Server scripts, workflows and deploy steps run with the least permission and trust only
    their own repository's inputs.
  - Redirects, fetches of URLs and file paths built from input can't be steered to other targets.
    A finding in any of these is a **Blocker**. Treat code-scanning and secret-scanning alerts on
    the PR as findings to answer, not noise. For a change that touches sign-in, accounts, access
    rules, migrations, deploy or server scripts, the stronger reviewer model applies.
- **Native first, then plugins, then our code:** new custom code (a flow, a token, a limiter, a
  service) comes with the issue's findings for each step of the
  [ladder](../../../docs/guidelines/development.md#native-first-then-plugins-then-our-code):
  native Payload, Next.js and React, official plugins, open-source plugins. Check one or two
  claims yourself and use judgment, not a checklist. Findings missing, or a step that clearly
  fits: **Changes requested**. A technical trade-off is the author's to decide, with the reasoning
  on the issue. Only a genuine product trade-off, a meaningful cost, a legal or privacy
  commitment, or a decision established best practice can't reasonably resolve, that the owner
  hasn't decided, is **Waits for owner**.
- **Guidelines and architecture:** the change follows the guidelines for what it touches
  ([`docs/guidelines/`](../../../docs/guidelines/README.md)) and puts code where
  [`docs/architecture/`](../../../docs/architecture/README.md) says it goes. For code under
  `src/`, check it against [`write-code`](../write-code/SKILL.md): the right group, business area
  and layer by the model's names, existing code and libraries reused instead of copied, tests for
  new rules, and files under 250 lines.
- **React and Next.js practice:** React and Next.js code follows the CRITICAL and HIGH rules of
  [`vercel-react-best-practices`](../vercel-react-best-practices/SKILL.md), and shared components
  follow [`vercel-composition-patterns`](../vercel-composition-patterns/SKILL.md). This repo's own
  rules come first where they differ (#424).
- **Web interface rules:** a UI change (components, pages, styles, markup) is checked against
  [`vercel-web-interface-guidelines`](../vercel-web-interface-guidelines/SKILL.md), with this
  repo's own rules first where they differ (#1261).
- **Fast by default:** a change to a public page, a query or what ships to the browser follows
  [Fast by default](../../../docs/guidelines/development-ui.md#fast-by-default-public-pages-first).
  A number the PR moves is explained, and a budget changed without its reason is **Changes
  requested**. A performance check that fires gets a verdict in the review: right, false alarm, or
  a miss when a speed change was not flagged.
- **Tool-neutral guidance:** a new rule, procedure or fact lands in `AGENTS.md`, `docs/` or
  `.agents/skills/`, never only in the Claude Code adapter (`CLAUDE.md`, `.claude/`), where
  Codex wouldn't see it.
- **Configuration over code:** environment-specific values come from env vars, and new env
  vars are documented in `.env.local.example`.
- **Dependencies:** new packages are needed, maintained, and version-compatible. The lockfile
  is updated.
- **Data and deploy:** database migrations, `.env.local` changes on the server, and the
  rollback plan are all spelled out in the PR.
- **UI changes:** check visually at mobile and desktop widths, in both themes. Check
  accessibility (labels, contrast, focus). When the pull request has a pull request preview, open
  it, check that its comment names the head commit you are reviewing (a different one is stale:
  say so and review locally), and walk the changed pages there; sign-in is in
  [`preview-sign-in`](../../../docs/process/preview-sign-in.md). With none, check locally.
- **`shared-component` label:** the change reaches every page that uses the changed code. Find
  those pages (grep the component or helper's imports) and check each one, not only the pages the
  PR names. Say in the review which pages you checked.
- **Links land where their text promises:** every link a neighbor can follow that the diff adds or edits gets its
  [second check](../../../docs/guidelines/content-marketing.md#every-link-lands-where-its-text-promises)
  here, on the head you review. Re-open each one yourself rather than trusting the author's list,
  because this review exists to catch what the author's check missed. Run
  `npx tsx scripts/link-check.mjs <url>...` for the status and redirects, then read each page
  against the link's words and its sentence. A link that is broken, or lands on a general, index,
  search or unrelated page instead of what it promises, is a **Blocker**. List in the review each
  link and where it landed.

## 4. Post the review on the PR

Group findings by severity:

- **Blocker:** must fix before merge (broken behavior, a security issue, an accessibility failure,
  a missing process step)
- **Major:** should fix before merge (a visual inconsistency, a content error, a UX regression)
- **Minor:** fine to fix in a follow-up issue (a style nit, an optimization). Never a guard-rail
  breach: those are Blockers

List policy changes under their own **Policy changes** heading, with the summary of the owner's decision
that covers them, never his exact words. They are for visibility, not findings, so they don't count
against Ready to merge. List separately any safeguard agents added that goes beyond what he decided,
so he can drop it if he wants.

```bash
gh pr review <number> --comment --body-file review.md
```

For a specific line, add inline comments in the web UI or with `gh api`. Post the review on the PR's
current head, so its `commit_id` records the head you reviewed. A later head needs a new review
unless this one still counts ([`change-workflow`](../change-workflow/SKILL.md#the-path-to-main), step 5).

End the review with a verdict. When a PR has findings to fix and also waits for the owner, the
verdict is **Changes requested**: it's fixed first, so he gets a clean PR.

- **Ready to merge:** no Blocker or Major left to fix, and every policy change is covered by the
  owner's recorded decision. The author then merges ([`change-workflow`](../change-workflow/SKILL.md),
  step 6).
- **Changes requested:** list them. The author fixes them and asks for a re-review.
- **Waits for owner:** the PR or its issue is labeled `needs owner`, it rests on a genuine product
  trade-off, a meaningful cost, a legal or privacy commitment, or a decision established best
  practice can't reasonably resolve, that the owner hasn't decided, or it changes policy he
  didn't ask for. The author labels the PR `needs owner`, asks him one plain question, and stops until he answers
  ([waits for owner](../../../docs/process/waits-for-owner.md)).
