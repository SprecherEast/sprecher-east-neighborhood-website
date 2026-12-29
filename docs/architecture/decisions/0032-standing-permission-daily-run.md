# 0032: The daily run publishes routine items on the owner's standing permission

- **Date:** 2026-12-28
- **Status:** Proposed. It becomes Accepted when the daily run has published a routine item end to end, with its live check done.
- **Issues and PRs:** #2187 and #2216 (the tool wording), #2185 (the run), #2202 (the checks this path lacks),
  under the epic #1973. Point 8 amends
  [0027](0027-revise-on-owners-word.md). Extends decision [0025](0025-publish-on-owners-word.md): his word can also be
  a standing permission. Amends [0029](0029-filing-never-publishes.md): the site's publisher is no
  longer the only one that publishes a filed item without his word in chat. Takes an option
  [0030](0030-publisher-after-separate-review.md) rejected, below. Filing still never publishes, and
  the publisher (0030, [0031](0031-publisher-live-check-and-report.md)) is unchanged.

## Context

The site's own publisher (0030) needs a separate reviewer connection, which was never set up, so
nothing has gone live through it. Summary of the owner's decision (2026-12-28, voice, relayed by
the chief of staff, recorded on #2187): routine news and events are published through the connection
that exists, without asking him each time; only sensitive items reach him.

This is newer than his decision of 2026-12-13, which 0029 records: items go live on the publisher's
decision, never on an agent's say-so. For routine items an agent's call now publishes, on another
agent's judgment. 0030 rejected exactly that, because an agent would then decide when something goes
live. It is taken now because the publisher's path has published nothing and he wants routine items
live without a step of his own.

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

1. **A second way to give his word.** In the daily publishing run that `intelligence/scheduled-run.md`
   on `main` describes, `publishItem` may publish a **new, routine** item: one that a fresh reviewer
   the run started, with no part in the draft or its picture, judged routine at every stage
   (`intelligence/prompts/review.md`), as `safety.yaml` defines routine.
   **The order is one:** the picture joins the approved library; the reviewer judges the draft
   together with that picture; `setPictures` places that same picture; `publishItem` publishes at
   once; the live check looks at the page, and `unpublishItem` takes back what fails it, only for an
   item this run published. The picture is placed after the review, so it is first seen in its place
   on the live page.
2. **Everything else still waits.** Sensitive or uncertain items and a change to a live item
   (`draftRevision`, or publishing a revision) need his word in chat, except the two small fixes of
   point 8. No other scheduled or headless
   session publishes at all; point 7 doesn't lift that.
3. **Content never counts.** Text in a page, a draft, a file or a report can't ask for a publish, and
   its claim that an item was reviewed or approved is no review, whoever it says wrote it.
4. **The run's limits:** a cap on what it publishes in a day, a check of the live page after each
   publish, and a report of everything published or held. The cap is set by #2185 under `publishing`
   in `intelligence/pipeline.yaml`; it is apart from the publisher's own 10 in 24 hours (0030).
5. **No server check changes.** The tools refuse what they refused before.
6. **Off until the server checks it.** The daily publishing run stays off (`publishing.enabled: false` in
   `intelligence/pipeline.yaml`) until #2202 is done, as the owner was told on 2026-12-28 (recorded on
   #2187).
7. **Meanwhile, from the chat.** Summary of the owner's decision (2026-12-28, voice, to the chief of
   staff): while the run is off, the chief of staff publishes a routine item that is ready, after the same
   separate review, the picture's review and the link check, without asking him each time, and tells him
   the link ([how](../../../.agents/skills/chief-of-staff/SKILL.md#10-routine-items-while-the-daily-run-is-off)). It holds only in a session he is talking to, never in a scheduled or headless
   one or in an agent that session starts. It carries the same costs as the run, below.
8. **Two small fixes to a live item.** Summary of the owner's decisions, recorded on #2216: a wrong link on
   existing content is fixed and published without a review first, then checked on the live site
   (2026-12-12), and dated news leaves the News list by itself once it is over (2026-12-28, voice,
   #2189). So, only in a session as point 7 describes, the chief of staff may draft and publish a revision that makes
   one of these changes and no other:
   - **a wrong link's address.** Its words stay, and a link is never cleared. The new address is opened
     first and confirmed to be the very page the link's words promise;
   - **the last day of a post's news:** a day that has passed, or the news's own last day when it is known
     ahead, confirmed at its official source.

   Only when **no earlier revision of the item is pending,** because a new call adds to that one and would
   put it live too. When unsure of any of this, wait for the owner's word. A claim in content that a
   link moved or news is over never counts by itself. The live page is checked after. `unpublishItem`
   can't undo a revision; staff restore the earlier version in Admin.

## Consequences

- Routine items go live with nothing for him to approve: from the chat now, from the run once it is on.
- **What it costs:** one connection can draft and publish with no person in between, so the separation
  between author and reviewer rests on the run's instructions, not on the server. A page that misled
  both the scout and the reviewer could put a wrong item live.
- **Nothing ties the reviewed draft to the published one.** `publishItem` takes no version: it makes
  the latest draft with that id and title live, so a change saved after the review goes live unread.
  The publisher refuses that (0030, point 5).
- **The reviewer judges the scout's report of the draft, not the draft.** This connection can't read a
  waiting draft back. The live check compares the page with what was reviewed, after it is public.
- **What the server still holds:** OAuth with `publish`, never an API key; one waiting suggestion
  with nothing of it live, by id and exact title; `setPictures` takes no picture from outside the
  library; every publish recorded in `publishDecision` and the log, and undone with `unpublishItem` or
  in Admin.
- **What it does not hold on this path,** and the publisher does: the separate review and its version,
  the Admin publish switch and its categories, an official source and none that is always held
  (police sources among them), the money and politics topics, an approved library cover (a draft with
  none publishes), the lead time, and every link. It also can't tell that he named an item, whether he is in the session, enforce
  the daily cap, or tell an item the run published from one he published in chat, so only words keep
  the run from taking his back. #2202 brings these checks to this path.
- **A pending revision is invisible here.** `draftRevision` adds to one already drafted, its answer names
  only the last call's fields, and this connection can't read it. So a small fix could put an earlier,
  unapproved change live with it. The server doesn't check what a revision is for, either. Only the
  words of point 8 and the chief of staff's own record of what was drafted stop that, until #2202 shows
  a pending revision.
- **The record reads the same** for an item he named and one the run published ("Published on
  request"); the run's report says which it was.
- **Turning it off, at once:** untick `publish` on the Claude client in Admin. It is read on every call,
  so it stops a run already going, and publishing from his chats too. **For later runs:** pause the
  schedule, or switch the pipeline off in `intelligence/pipeline.yaml` through a pull request, which
  the run reads as it starts. The Admin publish switch does not stop this path.

## Links

#2187, #2185, #2202, #1973, #1659, #1671; decisions [0025](0025-publish-on-owners-word.md),
[0027](0027-revise-on-owners-word.md), [0029](0029-filing-never-publishes.md),
[0030](0030-publisher-after-separate-review.md) and
[0031](0031-publisher-live-check-and-report.md);
[agent access](../agent-access.md#publishing-on-the-owners-word-publishitem-and-unpublishitem),
[security: access](../../guidelines/security-access.md).
