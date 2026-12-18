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
   `//host` or a bare `www.` name, holds it), and a link to one of the site's own pages or posts
   only to one that is published; then every link checked now: the text's, the registration link
   and the source link. A path on the site, and a linked page's own path, become full addresses on
   the site's public origin (`getServerSideURL`) and go through the same guarded check as any web
   address, so a page that answers 404, or redirects elsewhere, holds the item. Checking them
   against the router from inside the server would need its view of every page; asking the public
   site needs nothing new and is what a neighbor gets. The guard refuses a local or private
   address and any port, so where the server's own address is one (development, a preview on
   `localhost:3000`), every link to the site holds: it fails closed, never open. Each reason is in
   fixed words, and no check reads an item's or a judgment's text for its meaning.
3. **Final and passing holds.** A failed check keeps the item a draft for good: the review is
   settled `held` with every reason, and one line on the item lists them, written once per review.
   A link that only timed out, whose name the DNS could not look up or serve just then
   (`EAI_AGAIN`, `ETIMEOUT`, `ESERVFAIL`; not `ECONNREFUSED`, which the check gives for a refusing
   link server too), or that the check gave no answer for (never a pass), or a check or store that
   failed, leaves the review pending, counted as a try, until it is too old, when it is held. A
   read that fails throws: it is never taken for an item that is gone.
4. **Caps.** At most 5 reviews a pass, fewest tries first, then the oldest; at most 10 published in
   any 24 hours.
5. **Publishing as Admin does.** Through the area's review desk, approved, with a line naming the
   review, the reviewer's account and the time; the save refreshes the cache, search and run log
   as Publish in Admin does. The publisher names the reviewed version: the desk reads the item once
   more and publishes only while that version is still the latest, else it answers stale, changes
   nothing, and the review is held as stale. With no transactions, a save can still land between
   that check and the write, and Payload publishes whatever version is the latest when it writes.
   So after the write the desk asks the history which version went live (`confirmLive`): the
   version right below the one its publish wrote. The reviewed version, unchanged, confirms it. A
   version staff or the owner published in that moment stays live as they published it, and the
   desk answers stale. Any other version is taken back to the review queue at once (a server
   write with a fixed line), and the desk answers stale. When the history can't be read, doesn't
   show that publish, or the take-back fails, the desk logs an error and answers `liveUnreviewed`;
   it throws only before its write. Publishing the reviewed version's own content in the write was
   not chosen: it would mean copying every field, lists and relationships included, out of a
   version row by hand. Before publishing, the publisher claims the review:
   one conditional `UPDATE` from `pending` to `publishing` (Payload's own `update` finds the row and
   then writes it, so two runners could both pass it), then settles the claim as published or held.
   The job runs one at a time on its own queue and Payload claims each job the same way, so the
   review's claim is a second guard, not the only one. A publish that throws gives the claim back.
   One answered `liveUnreviewed` keeps it: the pass reports it and the job logs an error. A publish
   that went through, or kept its claim, counts toward the day's share, as a claim the store keeps
   does. A review left claimed for over 30 minutes (the process stopped between the claim and
   settling it, or what went live was not confirmed) is settled at the start of the next pass. An
   item live with that review's published line is asked `confirmLive` again: confirmed, the review
   is settled published; stale (taken back, or left live for staff), held as stale; and
   `liveUnreviewed` or an item that can't be read leaves the claim for the pass after. Otherwise it
   is held as stale when the item changed (or gone), and given back to pending. The job logs a
   recovered claim as a warning and one kept as `liveUnreviewed` as an error. The review log's
   other writes leave a claim alone: a new review supersedes only pending reviews, and a try is
   counted only on a pending one, each in one conditional write; a review's reasons are written
   just before it is settled, never through Payload's whole-row update, so none is left held with
   no reasons.

   **What is guaranteed.** The publisher never settles a review as published unless the desk
   confirmed, from the history, that the version it put live is the reviewed one. Only two things
   stay live without that: a version staff or the owner published themselves just before the
   write, and, until a take-back succeeds, a version the desk could not confirm or take back. That
   second case is logged as an error at once, and its claim is kept, so recovery tries again on
   every pass once the claim is 30 minutes old, logging an error each time it still can't; with a
   pass every 15 minutes, such a version can stay live for up to three passes (some 45 minutes),
   or longer while the take-back keeps failing or the history doesn't show the publish, and staff
   can take it back by hand. A version taken back has been live for that moment and needs staff to publish it.

6. **Off switches, nothing new on.** The Admin switch (Agents > Publish rule) is the off switch:
   off, a pass reads nothing and every review waits (except the live check of decision
   [0031](0031-publisher-live-check-and-report.md) §7, which only takes back). Switching off or expiring the reviewer's
   client, or unticking `review`, holds its pending reviews on the next pass. The switch, the
   categories listed and the reviewer's access are read again right before each publish, after the
   links: the switch turned off in the middle of a pass stops it there, the review left pending and
   untried, and a category taken off or a reviewer's access lost by then holds it. Reviews come only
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
- The link check runs from the server, behind the guards of #2042, and asks the site's own pages
  at its public address, as a neighbor would open them.

## Addendum: switched on (#1658, 2026-12-18)

What routine means is the owner's definition (2026-12-13, recorded on #1658), kept once as `routine`
in `intelligence/safety.yaml` beside the safety meaning; the reviewer judges against it and the
publish rule's generated copy carries it, with the drift test of 0024 point 5; the scout stages are
given only the safety meaning and the always-held sources. A reviewed migration
(`20261218_120910_publish_switch_on`), since site settings never change through the browser admin,
sets the switch on with the Community category alone and replaces any list there: meetings,
development, and taxes and budget are city decisions, politics or money, which wait for the owner.
With no Community category it switches it off, so it never stays on with another list; rolling it
back switches it off and clears the list. The owner, or any admin, can still switch it off or change
the list in Admin at any time: the publisher reads both at the start of a pass and again before each
publish (point 6). The migration runs after the live check's own (`20261215_055932_live_check`), so
the switch comes on only once the publisher already checks each item live after publishing and takes
back one that fails ([0031](0031-publisher-live-check-and-report.md)).

## Links

#1976, #1973, #2040, #2043, #2044, #2042, #2047; decisions [0024](0024-agent-publish-rule.md) and
[0029](0029-filing-never-publishes.md); [agent access](../agent-access.md#the-sites-publisher-publishrevieweddrafts),
[security: access](../../guidelines/security-access.md).
