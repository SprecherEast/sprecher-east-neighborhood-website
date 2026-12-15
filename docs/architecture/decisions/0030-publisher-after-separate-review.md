# 0030: The site's publisher puts a draft live only after a separate review, in a job with fixed checks

- **Date:** 2026-12-15
- **Status:** Proposed. It becomes Accepted when the publisher has published a reviewed scout item in
  production with the Admin switch on.
- **Issues and PRs:** #1976, under the epic #1973; takes over the publishing that decision
  [0029](0029-filing-never-publishes.md) took away from filing, and runs the publish rule of
  decision [0024](0024-agent-publish-rule.md) after a separate review (#2043) on separate
  connections (#2044).

## Context

Since 0029, filing only drafts. Summary of the owner's decision (2026-12-13, recorded on #1973):
scout items that pass every check go live on their own, decided by the site's own publisher once a
separate reviewer has judged them. The review log (#2043) keeps that reviewer's judgment against
the version it read, and the reviewer and the scout now have connections of their own (#2044).
What was missing is the step that reads a review and publishes, without any agent able to steer it.

## What we considered

- **Native and official:** Payload's jobs queue: a task with a `schedule` (cron and queue), a
  runner per queue (`jobs.autoRun`), and the `beforeSchedule` hook the retention tasks already use
  to queue stuck jobs again. Used as they are, on a queue of its own so a slow pass never holds up
  retention or scheduled publishing. Payload's own `schedulePublish` task publishes one document at
  a set time as the user who asked; it has no checks to run first. Not chosen.
- **An MCP tool the reviewer calls to publish:** an agent would then decide when something goes
  live, which 0029 rules out. Not chosen.
- **Third party:** no cron service or package is needed; the app's own runner already serves the
  retention queue. The link check is the site's own SSRF-guarded one (#2042).
- **Publishing as part of `recordReview`:** a review would publish in the reviewer's request, with
  its credential; the separate step can check the reviewer's access again and back off on a timeout.
  Not chosen.

## Decision

1. **A job, not a tool.** `publishReviewedDrafts` runs every 15 minutes on the `agent-publisher`
   queue, one job at a time, as nobody. No credential can call it.
2. **Fixed checks, the network last.** For each pending review, in order: the review is under 72
   hours old, checked before any store is read, so a review too old is held even while a store
   fails; the reviewer's account is still an agent and every client acting as it is on, unexpired
   and holds `review`; the review is of the item's current version; its judgment is complete and routine;
   the reviewer did not file the item; the item is a new waiting suggestion a run filed, never live;
   the publish rule's kind, categories and source; an approved library cover that is also the link
   preview, with no picture line left; an event at least `MIN_LEAD_DAYS` days ahead (copied from
   `intelligence/pipeline.yaml`); a body that can be written as Markdown; every link either a web
   address or a path on the site (the editor's `isSitePath`; anything else, such as `mailto:`,
   `//host` or a bare `www.` name, holds it); then every web address among the text's links, the
   registration link and the source link checked now. A path on the site is let through unasked:
   checking it against the site's routes would need the router's view of every page, and an editor
   could not have saved a path that leaves the site. Each reason is in fixed words,
   and no check reads an item's or a judgment's text for its meaning.
3. **Final and passing holds.** A failed check keeps the item a draft for good: the review is
   settled `held` with every reason, and one line on the item lists them, written once per review.
   A link that only timed out, whose name the DNS could not look up just then (`EAI_AGAIN`,
   `ETIMEOUT`), or that the check gave no answer for (never a pass), or a check or store that
   failed, leaves the review pending, counted as a try, until it is too old, when it is held.
4. **Caps.** At most 5 reviews a pass, fewest tries first, then the oldest; at most 10 published in
   any 24 hours.
5. **Publishing as Admin does.** Through the area's review desk, approved, with a line naming the
   review, the reviewer's account and the time; the save refreshes the cache, search and run log
   as Publish in Admin does. The publisher names the reviewed version: the desk reads the item once
   more and publishes only while that version is still the latest, else it answers stale, changes
   nothing, and the review is held as stale. Before publishing, the publisher claims the review:
   one conditional `UPDATE` from `pending` to `publishing` (Payload's own `update` finds the row and
   then writes it, so two runners could both pass it), then settles the claim as published or held.
   The job runs one at a time on its own queue and Payload claims each job the same way, so the
   review's claim is a second guard, not the only one. A publish that throws gives the claim back;
   one that went through counts toward the day's share even if settling it fails, as a claim the
   store keeps does. A review left claimed (the process stopped between the claim and settling it)
   stays `publishing`, counted and never tried again: staff see it, and its item needs a new review
   if it did not go live.
6. **Off switches, nothing new on.** The Admin switch (Agents > Publish rule) is the off switch:
   off, a pass reads nothing and every review waits. Switching off or expiring the reviewer's
   client, or unticking `review`, holds its pending reviews on the next pass. Both are read again
   right before each publish, after the links: the switch turned off in the middle of a pass stops
   it there, the review left pending and untried, and a reviewer's access lost by then holds it. Reviews come only
   from an OAuth reviewer connection: the two review tools are offered to no API key
   (`OAUTH_ONLY_TOOLS`), since the publisher reads only the reviewer's OAuth clients, and a key
   that could record a review would leave one its off switch can't reach.
7. **Logs** carry counts and review ids, never an item's text.
8. **`SuggestionIntake.hold` goes.** Filing no longer falls back to a held draft (0029), and the
   publisher holds by settling the review and adding a line, so the kernel's `hold` had no caller;
   it is removed with its contract cases.

## Consequences

- The only way an AI agent's item goes live by itself is a separate agent's routine review of that
  exact version, checked again by the server at the moment of publishing, with the switch on.
- Easier: what kept an item a draft is on the item and on its review, in fixed words.
- Harder: an item waits up to 15 minutes after its review, and a busy day stops at 10.
- A held item is not reconsidered: a new review of a new version is needed.
- The link check runs from the server, behind the guards of #2042.

## Links

#1976, #1973, #2040, #2043, #2044, #2042, #2047; decisions [0024](0024-agent-publish-rule.md) and
[0029](0029-filing-never-publishes.md); [agent access](../agent-access.md#the-sites-publisher-publishrevieweddrafts),
[security: access](../../guidelines/security-access.md).
