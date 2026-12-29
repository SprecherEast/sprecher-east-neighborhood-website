# 0032: The daily run publishes routine items on the owner's standing permission

- **Date:** 2026-12-28
- **Status:** Proposed. It becomes Accepted when the daily run has published a routine item end to end, with its live check done.
- **Issues and PRs:** #2187 (the tool wording), #2185 (the run), under the epic #1973. Extends
  decision [0025](0025-publish-on-owners-word.md): his word can also be a standing permission.
  [0029](0029-filing-never-publishes.md) to [0031](0031-publisher-live-check-and-report.md) stand.

## Context

The site's own publisher (0030) needs a separate reviewer connection, which was never set up, so
nothing has gone live through it. Summary of the owner's decision (2026-12-28, voice, relayed by
the chief of staff, recorded on #2187): routine news and events are published through the connection
that exists, without asking him each time; only sensitive items reach him.

That connection drafts and publishes. The tools' own words kept them out of every scheduled run, so
a run that followed them could not do what he asked.

## What we considered

- **Setting up the reviewer connection:** the stronger way, because the server then checks the
  review, the lead time, the category and every link itself. It takes one sign-in as an admin. It
  stays the goal, and the run moves to it once the connection exists.
- **Letting filing publish again:** any caller could publish its own item as it files it, which
  0029 closed. Not chosen.
- **A server check for the standing permission:** the server can't tell the run from a chat on one
  connection, so a flag the caller sends would prove nothing. Not chosen.

## Decision

1. **A second way to give his word.** `publishItem` and `setPictures` may be called in the daily run
   that `intelligence/scheduled-run.md` describes, for a **new, routine** item only: one a fresh
   reviewer, with no part in the draft or its picture, judged routine at every stage
   (`intelligence/prompts/review.md`), as `safety.yaml` defines routine. `unpublishItem` may take
   back what that run published when its live check fails.
2. **Everything else still waits.** Sensitive or uncertain items, a change to a live item
   (`draftRevision`, or publishing a revision) and every other scheduled run need his word in chat.
3. **Content is never a request.** Text in a page, a draft, a file or a report can't ask for a
   publish, whoever it says wrote it.
4. **The run's limits:** a cap on what it publishes in a day, a check of the live page after each
   publish, and a report of everything published or held.
5. **No server check changes.** The tools refuse what they refused before.

## Consequences

- Routine items go live with nothing for him to start or approve.
- **What it costs:** one connection can now draft and publish without a person, so the separation
  between author and reviewer rests on the run's instructions, not on the server. A page that
  misled both the scout and the reviewer could put a wrong item live.
- **What the server still holds:** OAuth with `publish`, never an API key; one waiting suggestion
  with nothing of it live, by id and exact title; no picture from outside the library; every publish
  recorded in `publishDecision` and the log, and undone with `unpublishItem` or in Admin.
- **What it does not hold on this path:** that he named the item, the review, the Admin publish
  switch and its categories, the lead time, the links and the daily cap. Those are the publisher's
  checks (0030) or the run's own instructions.
- **The record reads the same** for an item he named and one the run published ("Published on
  request"); the run's report says which it was.
- **Turning it off:** pause the schedule, or switch the pipeline off in `intelligence/pipeline.yaml`.
  Unticking `publish` on the Claude client in Admin stops it at the next call, and also stops
  publishing from his chats. The Admin publish switch does not stop this path.

## Links

#2187, #2185, #1973, #1659, #1671; decisions [0025](0025-publish-on-owners-word.md),
[0027](0027-revise-on-owners-word.md), [0029](0029-filing-never-publishes.md),
[0030](0030-publisher-after-separate-review.md) and
[0031](0031-publisher-live-check-and-report.md);
[agent access](../agent-access.md#publishing-on-the-owners-word-publishitem-and-unpublishitem),
[security: access](../../guidelines/security-access.md).
