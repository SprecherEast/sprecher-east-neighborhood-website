# 0031: The site's publisher checks each item it put live once more, and the scout's report lists its decisions

- **Date:** 2026-12-15
- **Status:** Proposed. It becomes Accepted when the live check has checked an item the publisher
  put live in production and a scout report has listed the publisher's decisions.
- **Issues and PRs:** #1977, under the epic #1973; adds to decision
  [0030](0030-publisher-after-separate-review.md) and amends its point 6 for the live check alone.

## Context

Decision 0030 publishes a reviewed draft only when every link lands at that moment. What a neighbor
then opens is the live page, built after the publish: the item's own address can still fail (a
slug, a route or a render that breaks), and a link that landed a minute before can stop landing.
The issue asks for one more check of the live page, run by the server, that takes a failure back
through the same path as `unpublishItem`, and for the scout's report to list every automatic
publish and hold, so the owner sees what went live without opening Admin.

## What we considered

- **Native and official:** Payload's jobs queue again. The live check runs as a second step of the
  publisher's own job, on its queue, one job at a time, so a check and a publish never run side by
  side and no new schedule or queue is needed. A task of its own on another queue was not chosen:
  it could take back an item while a publish pass still holds it. A collection `afterChange` hook
  right after the publish was not chosen: the page is not built yet, and a hook can't wait and try
  again.
- **The script `scripts/link-check.mjs --page --outbound`:** a command-line tool that loads the page
  in JSDOM and checks every link on it, site navigation included. Not run from the server: it is
  not server code and has no SSRF guard. The job asks the same questions with the server's guarded
  check (`nodeLinkCheck`, #2042): the item's own page at the site's public address, then every link
  the item itself shows (its text, registration and source links, the site's own as full
  addresses), the ones the publish check asked.
- **For the report, the scout reading the review log:** it would see every review's judgment and
  the reviewer's account, which 0030 keeps from agents, and need a new scope. Not chosen. **A new
  MCP tool:** one more tool and scope rule to keep. Not chosen. **A virtual field on the run log**
  (Payload's `virtual` field with an `afterRead` hook): the scout's existing `findAgentRuns`, its own
  runs only, returns it, through the same allowlisted view. Chosen.
- **Third party:** nothing new.

## Decision

1. **When.** A review the publisher settled `published` is due its live check 10 minutes after the
   publish (`LIVE_CHECK_LIMITS` in `domain/liveCheck.ts`). Each pass checks at most 5, fewest tries
   first, then the oldest, after its publish step.
2. **Once.** The review records the outcome (`liveCheck`: `lands`, `taken-back` or `skipped`, with
   `liveCheckedAt`) in one conditional write that lands only while none is recorded, so a publish
   is checked once. The review stays `published`, so it still counts toward the day's share.
   Reviews published before this change have none, and are checked after the deploy.
3. **Only the publisher's own version.** As `confirmLive` reads it (0030 §5): the item is live and
   its latest version is the one the publisher's line ends, and the version before it is not.
   Staff saved, published or took it back since: `skipped`, and the item is not touched. A history
   that can't be read waits, and after the last try is `skipped`. The item is read again right
   before a take-back, and changed by then, it is `skipped`.
4. **What takes it back.** The page or a link that answers wrong (broken, moved elsewhere, refused,
   not a web address, or a site page no longer published) takes the item back at once. A "not
   now" answer (a timeout, a DNS lookup that can't answer just then, no answer at all) or a check
   or store that fails waits for the next pass, counted as a try; at the third try it takes the
   item back (fail closed), about half an hour after the first.
5. **How.** Through the area's review desk, `takeBack`, the path `unpublishItem` uses: the item
   goes back to the review queue as a draft, with one fixed line naming the review, the time and
   each reason. The reasons are fixed words only (`LIVE_CHECK_HOLD`, the link check's, the
   publisher's), stored on the review. When the take-back saved but the review was not yet
   recorded, the next pass reads the line on the item and records it. The scout can't place a
   picture on an item once taken back (`draftPictures.ts`).
6. **The Admin switch.** Off, the publisher publishes nothing, as before; the live check still runs,
   because it only takes back and never publishes. Switching publishing off should not leave a
   broken item live. This amends 0030 §6, "off, a pass reads nothing", for this step alone.
7. **Development and previews.** The guard refuses a local address and any port, so where the
   site's public address is one (`localhost:3000`), every live page check fails and an item put
   live there is taken back: closed, as 0030 §2 already fails links to the site.
8. **The report.** A run's read gives, to an agent only, `publisherDecisions`: each item that run
   filed which the publisher published (with the address it is live at now and why it passed),
   held, or took back after its live check (with every reason), in fixed words only, ids as
   numbers. Nothing is stored; staff read the run's reviews in Admin. A read that fails gives
   `null` and is logged, so the run still reads. The scout lists, under "Published automatically"
   and "Held", every decision since its last run, from this run and its earlier ones
   ([scheduled run](../../../intelligence/scheduled-run.md#what-the-sites-publisher-decided)).
9. **Logs** carry counts and review ids, never an item's text.

## Consequences

- An item the publisher put live is checked once more as a neighbor opens it, and stays live only
  when its page and links still land, or staff changed it first.
- The owner reads every automatic publish and hold in the next report, with the address to open.
- Harder: a live item can be taken back up to about an hour after it went live, also with
  publishing switched off; a busy pass checks 5. An item taken back needs staff, or a new review
  of a new version, to go live again.
- Each read of a run by an agent costs one query on the review log and one per item still live.

## Links

#1977, #1973, #1976, #2042; decisions [0030](0030-publisher-after-separate-review.md) and
[0029](0029-filing-never-publishes.md); [agent access](../agent-access.md#the-live-check-after-a-publish),
[security: access](../../guidelines/security-access.md).
