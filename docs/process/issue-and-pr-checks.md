# The issue check and the pull request gate

The two automatic checks on how work is filed and shipped: what each rule is, its stable ID, and
what it does. They are described here, not in [how we work](project-management.md), to keep that
page short. Dependabot pull requests are exempt from the gate. The rules live in
`.github/scripts/` and run from `.github/workflows/`. The one-line fixes are on the generated [filing checklist](filing-checklist.md), which sessions read before filing.

## The pull request gate

The `PR Policy` check (`.github/workflows/pr-policy.yml`, rules in `.github/scripts/pr-body.mjs`)
fails a pull request with one line per broken rule, each starting with a stable ID, so a failure
can be fixed in one try and counted ([#970](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/970)).

| ID               | The rule                                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `PR-CLOSES`      | The description closes exactly one issue with `Closes #N`; `Part of #N` does not count.                                                |
| `PR-LINKED`      | The link works both ways: the issue's timeline shows the pull request (a keyword does it).                                             |
| `PR-LABELS`      | The issue has one type, at least one area and one priority label.                                                                      |
| `PR-ASSIGNED`    | The issue is assigned, after its start note. Assigning alone does not start it.                                                        |
| `PR-STARTED`     | A start note on the issue (`### [STEP]` with a `Branch:` line) names the pull request's branch.                                        |
| `PR-BRANCH`      | The branch is `agent/<role-tag>/<issue>-<description>` or `<name>/<issue>-<description>`, or `claude/`.                                |
| `PR-MILESTONE`   | The issue has a milestone (Backlog until planned). An epic is optional, so none is needed.                                             |
| `PR-GROOMED`     | The issue has no `needs grooming` label. Groom it, then edit the PR description to re-run the check.                                   |
| `PR-SECTIONS`    | Every template section is filled in.                                                                                                   |
| `PR-SELF-REVIEW` | The self-review answers each item.                                                                                                     |
| `PR-KNOWLEDGE`   | The knowledge note follows the behavior change, or the change is declared absent. Run it locally first with `npm run knowledge:check`. |
| `PR-E2E`         | An end-to-end exemption gives its reason.                                                                                              |

In a stack, only the bottom pull request targets `main` and GitHub reads a closing keyword only
there ([`stacked-prs`](../../.agents/skills/stacked-prs/SKILL.md#when-to-stack)), but GitHub runs
the default-branch checks for every pull request in the stack, and a mention still reaches the
issue's timeline, so each layer passes on its own with its own `Closes #N`.

## The issue check

When an issue is filed or changed, the `Issue Policy` workflow (`.github/workflows/issue-policy.yml`,
rules in `.github/scripts/issue-policy.mjs`,
[#969](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/969)) checks it
against the [Definition of Ready](project-management.md#definition-of-ready). GitHub cannot stop an issue being filed, so it only warns:
one comment, kept up to date in place and never repeated, lists each failed rule with its ID and a
one-line fix, and the issue gets the `needs grooming` label. When everything passes, the label
goes and the comment says so. The check owns the label: it removes it from an issue that passes
and puts it back on one that still fails, so adding or removing it by hand changes nothing. An
issue with the label is not Ready: the planner app runs the same rules, so `ready` on a failing
issue leaves its card in Backlog. The check only warns, but the pull request gate (`PR-GROOMED`)
fails a pull request whose issue still has the label. The gate reads the label when it runs, and
the issue check removing it starts nothing, so after grooming, edit the PR description to re-run.
The gate also checks the issue's labels, assignee and milestone (`PR-LABELS`, `PR-ASSIGNED`,
`PR-MILESTONE`), reading them the same way. It is stricter in one place: it asks
for exactly one priority label, where the gate accepts one or more. Pull requests, closed issues
and issues filed by a bot are not checked. An epic is exempt from every rule (a parent issue has
no files or checkboxes of its own), so one that was flagged before it became an epic loses the
label and its comment is marked clear on the next run.

Both gates and Issue Labels read a body without its HTML comments, as Markdown renders it. A
comment opener that is never closed hides everything after it, from the opener to the end of the
text, even inside a code span or a code block. A code block is no cover, so leave the opener out
and describe it in words; otherwise the later answers or sections count as missing.

| ID                 | The rule                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ISSUE-TYPE`       | Exactly one type label.                                                                                                                                                 |
| `ISSUE-AREA`       | At least one area label.                                                                                                                                                |
| `ISSUE-PRIORITY`   | Exactly one priority label.                                                                                                                                             |
| `ISSUE-SUMMARY`    | A plain-language summary section (the forms call it Problem).                                                                                                           |
| `ISSUE-CRITERIA`   | Acceptance criteria with at least one checkbox that has text.                                                                                                           |
| `ISSUE-FILES`      | "Files likely touched" and "Must not touch" filled in, or `None`.                                                                                                       |
| `ISSUE-MILESTONE`  | A milestone (Backlog until planned). An epic is optional, so there is no parent check.                                                                                  |
| `ISSUE-DUPLICATES` | An "Existing work compared" section (or "Duplicate check"): what was searched and why this is new work. Asked only when a session creates the issue, not of older ones. |

## Where the rules run before the check does

The issue check only warns after the issue exists, so a session meets the same rules earlier
([#1300](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1300)):

- **At session start,** a Claude Code hook (`.claude/hooks/session-start.mjs`) shows the short process
  reminder: read the filing checklist, search for duplicates, post the start note naming the branch
  before the first commit and then assign, never move a card by hand, read the card afterwards.
  Claude Code runs the repository's hooks only when the session starts in the repository folder; a
  cloud session started in a folder above it runs none of them, and has no git hooks installed
  either (checked 2026-12-13, #1969). What every tool loads there is `AGENTS.md`, which names the
  start note, so the pull request gate (`PR-STARTED`, `PR-BRANCH`) is the gate that holds for all.
- **At filing,** the Bash hook (`.claude/hooks/filing.mjs`) refuses `gh issue create` (or its alias `gh issue new`) and a `gh api`
  POST to the issues endpoint when the issue would fail the rules above plus `ISSUE-DUPLICATES`. It
  reads the body from `-f body=`, `-F body=@file`, `--body-file` or `--input <file>`; a body on
  standard input, a shell expansion (`"$(cat f)"`) or a path with `$` or `~` can't be read, so it is
  refused with how to pass the file (use an absolute path). A body that
  starts with `$` or a backtick is read as an expansion, so write it to a file. `--web` opens the
  browser form, which asks for the sections itself, so it is not checked; `--editor` is refused,
  as the hook cannot see what is typed there. Labels, comments, sub-issues and fields on an
  existing issue are untouched. Only this hook enforces `ISSUE-DUPLICATES`: the issue check does not ask it
  of existing issues, and an issue filed through the API never sees the forms. Other tools get that
  rule from the issue forms, which ask for "Existing work compared", and from the filing checklist.
- **After a claim, a pull request and a merge,** `node .github/scripts/card-history.mjs <issue>`
  lists who changed the card's status and exits 1 on a change made by a person's login; the board moves
  by itself ([how](project-management.md#the-board)), so that is expected only for the documented
  fallback, which the issue records.
