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
   publish (`LIVE_CHECK_LIMITS` in `domain/liveCheck.ts`), so its first check is on the job's next
   pass, about 15 minutes after the publish. Each pass checks at most 5, fewest tries first, then
   the oldest, after its publish step. A publish more than a day old when its check comes due is
   `skipped`, nothing asked.
2. **Once.** The review records the outcome (`liveCheck`, with `liveCheckedAt`) in one conditional
   write that lands only while none is recorded, so a publish is checked once: `lands`,
   `taken-back`, `skipped`, `unreachable` (the site's own page or links could not be confirmed) or
   `not-taken-back` (the site would not save the take-back). The review stays `published`, so it
   still counts toward the day's share. Reviews published before this change have none: those
   published within the day are checked after the deploy, older ones are `skipped`.
3. **Only the publisher's own version.** As `confirmLive` reads it (0030 §5): the item is live and
   its latest version is the one the publisher's line ends, and the version before it is not.
   Staff saved, published or took it back since: `skipped`, and the item is not touched. The item
   is read again right before a take-back, and the take-back names the version just read, so a
   staff save landing in between is left alone (the review desk answers `stale`): `skipped`. The
   guard narrows that window rather than closing it: a save landing between the desk's own read and
   its write is taken back with the item, and staff publish it again in Admin.
4. **What takes it back.** The item's own page, and its links to the site (paths, documents, and
   full addresses on the site's own host, a `www.` before it not counting, the same port), are the
   site's own addresses: the site saying it has no such page (404 or 410) takes the item back. A
   server error or a redirect on the item's own page is asked again, and at the third try the same
   pass asks the collection's control page (`/events` or `/posts`) through the same guarded check:
   when it lands, the trouble is this item's page, and the item is taken back; when it fails too,
   the site is `unreachable`. Any other failure there (a refused or reset connection, a name or TLS
   failure, its edge turning the check away with 401, 403 or 429, a server error or a redirect on a
   link to the site, a timeout, an address the guard refuses, a live path the site's own address
   can't make an address of) is about reaching the site, not about the item: asked again, and at
   the third try recorded `unreachable`, the item left live. Every other link keeps the publish
   check's rules: one that answers wrong (broken, moved elsewhere, refused, not a web address, or a
   site page no longer published) takes the item back at once; a "not now" answer (a timeout, a DNS
   lookup that can't answer just then, no answer at all) waits for the next pass, counted as a
   try, and at the third try takes it back (fail closed), about half an hour after the first.
5. **Every wait ends.** By the third try: a check that fails takes back the publisher's own version
   (fail closed); an item, or its history, that can't be read is `skipped`; a take-back the site
   won't save is `not-taken-back`, with its reasons on the review. A check that throws fails closed
   because nothing vouches for the page, as the publish check holds an item it can't ask; a server
   error with a failing control page is an answer that the whole site is down, which taking every
   item back would not fix, so that is left to staff.
6. **How.** Through the area's review desk, `takeBack`, the path `unpublishItem` uses: the item
   goes back to the review queue as a draft, with one fixed line naming the review, the time and
   each reason. The reasons are fixed words only (`LIVE_CHECK_HOLD`, the link check's, the
   publisher's), stored on the review. When the take-back saved but the review was not yet
   recorded, the next pass reads the line on the item and records it. The scout can't place a
   picture on an item once taken back (`draftPictures.ts`).
7. **The Admin switch.** Off, the publisher publishes nothing, as before; the live check still runs,
   because it only takes back and never publishes. Switching publishing off should not leave a
   broken item live. This amends 0030 §6, "off, a pass reads nothing", for this step alone. The
   job's two steps run and log on their own: one that fails leaves the other to run, and fails
   the job once both have run.
8. **Development and previews.** The guard refuses a local address and any port, so where the
   site's public address is one (`localhost:3000`), the item's own page can't be asked: an item put
   live there is recorded `unreachable` and stays live, logged as an error, while 0030 §2 already
   holds an item linking to the site there.
9. **The report.** A run's read gives, to an agent only, `publisherDecisions`: each item that run
   filed which the publisher published (with the address it is live at now and why it passed),
   held, or took back after its live check (with every reason), in fixed words only, ids as
   numbers. It never tells how the reviewer judged: a hold for anything the separate review found
   reads as one line, that the review did not clear it for automatic publishing. Nothing is
   stored, and a field an agent sends is not kept; staff read the run's reviews in Admin. A read
   that fails gives `null` and is logged, so the run still reads. The scout lists, under
   "Published automatically" and "Held", every decision since its previous run ended, from this
   run and its earlier ones
   ([scheduled run](../../../intelligence/scheduled-run.md#what-the-sites-publisher-decided)).
10. **Logs** carry counts and review ids, never an item's text. An item `unreachable`,
    `not-taken-back`, or not read by its last try is logged as an error, for staff.

## Consequences

- An item the publisher put live is checked once more as a neighbor opens it, and stays live only
  when its page and links still land, or staff changed it first; a site that can't be reached
  leaves it live and tells staff, so an outage takes nothing back.
- The owner reads every automatic publish and hold in the next report, with the address to open.
- Harder: a live item can be taken back up to about 45 minutes after it went live, also with
  publishing switched off; a busy pass checks 5. An item taken back needs staff, or a new review
  of a new version, to go live again. A page that fails with a server error or a redirect for this
  item alone is taken back at its third try, once the collection's control page lands, which costs
  one more request; while the whole site fails, every item stays live until staff, told by the
  log, act.
- Each read of a run by an agent costs one query on the review log and one per item still live.

## Links

#1977, #1973, #1976, #2042; decisions [0030](0030-publisher-after-separate-review.md) and
[0029](0029-filing-never-publishes.md); [agent access](../agent-access.md#the-live-check-after-a-publish),
[security: access](../../guidelines/security-access.md).
