# Intelligence sources

The approved sources for the neighborhood intelligence agents (#255), checked on **2026-10-24**
for #271, extended by a hand sweep on **2026-11-10** (#1001) and widened on **2026-12-12**
(#1850, [below](#wider-local-sources-1850)) and on **2026-12-29** (#2200, [below](#around-town-and-openings-to-apply-2200)). The machine-readable registry is [`sources.yaml`](sources.yaml): one entry per source,
with its feed URL, format, owner, scope, audiences, access limits, cadence, result and an example
item. This page explains the results and what to fix. Change both only through a pull request.

## How each source was checked

Each candidate's feed or page was fetched and read on 2026-10-24: content type, whether it parses,
the newest item and its date, IDs for deduplication, and whether items are about the area. Feed
URLs come from the source's own pages or from search results, never guessed. A URL listed in older
docs counts only if it answered as a feed that day.

- **valid**: answered with a working feed, API or readable page and current items, on paths
  robots.txt allows. The daily runner polls a valid source only when it has a `pilotRank`, which
  needs a parser for it; the [scheduled scout](scheduled-run.md#reading-the-registry) reads every
  valid source whose cadence is due (the "scout" rows below).
- **invalid**: the listed URL isn't a feed, or failed.
- **restricted**: reachable only by paying, signing in, passing a bot gateway (a Cloudflare or
  Akamai challenge) or ignoring the site's robots rules. The reason is recorded, never got around.
- **pending**: a useful source with no feed found yet; not collected.

Only `valid` sources are ever fetched automatically.

## Results

| Source                          | Format   | Result     | Pilot |
| ------------------------------- | -------- | ---------- | ----- |
| City meetings (Legistar API)    | JSON API | valid      | 1     |
| Pinney Library events           | iCal     | valid      | 2     |
| City legislation (Legistar API) | JSON API | valid      | 3     |
| Madison365                      | RSS      | valid      | 4     |
| Spectrum News 1 Madison         | RSS      | valid      | later |
| Madison Parks events            | HTML     | valid      | 10    |
| District 16 alder blog          | HTML     | valid      | 7     |
| City of Madison news            | HTML     | valid      | 8     |
| City public information mtgs    | HTML     | valid      | 6     |
| WisDOT I-39/90/94 meetings      | HTML     | valid      | 5     |
| Dane County press releases      | HTML     | valid      | scout |
| madison.com                     | RSS      | restricted | no    |
| The Capital Times               | RSS      | restricted | no    |
| Channel 3000                    | HTML     | invalid    | no    |
| Madison Police incident reports | RSS      | valid      | 9     |
| City street and lane closures   | HTML     | valid      | 15    |
| Road Closures open-data layer   | JSON API | invalid    | no    |
| 511 Wisconsin events API        | JSON API | pending    | no    |
| Door Creek Park ski trails      | HTML     | valid      | 13    |
| Door Creek Park ice rink        | HTML     | valid      | 14    |
| Greater Madison MPO events      | HTML     | valid      | 11    |
| Dane County Farmers' Market     | HTML     | pending    | no    |
| Cottage Grove Chamber events    | HTML     | pending    | no    |
| Henry Vilas Zoo lights          | HTML     | pending    | no    |
| Visit Madison holiday guide     | HTML     | pending    | no    |
| Other alders' weekly roundups   | HTML     | valid      | 12    |
| MMSD boundary review            | HTML     | restricted | no    |
| Metro Transit public hearings   | HTML     | pending    | no    |
| Metro Transit developer feeds   | HTML     | pending    | no    |
| National Weather Service API    | JSON API | pending    | no    |
| City streets holiday collection | HTML     | pending    | no    |
| United Way volunteer listings   | HTML     | pending    | no    |
| Goodman Community Center        | HTML     | pending    | no    |
| The Sylvee (around town)        | HTML     | valid      | 16    |
| Overture Center (around town)   | HTML     | restricted | no    |
| Madison Children's Museum       | JSON API | valid      | scout |
| Children's Theater of Madison   | JSON API | valid      | scout |
| Aldo Leopold Nature Center      | JSON API | valid      | scout |
| Clean Lakes Alliance            | JSON API | valid      | scout |
| Henry Vilas Zoo events          | iCal     | valid      | scout |
| Dane County Parks events        | HTML     | valid      | scout |
| DCFM winter market              | HTML     | valid      | scout |
| Monona Terrace events           | HTML     | valid      | scout |
| Isthmus                         | RSS      | valid      | 17    |
| WORT 89.9 FM                    | RSS      | valid      | scout |
| Cottage Grove agenda center     | HTML     | valid      | scout |
| Sun Prairie community events    | HTML     | valid      | scout |
| Olbrich Botanical Gardens       | HTML     | restricted | no    |
| Visit Madison events calendar   | HTML     | restricted | no    |
| Garver Feed Mill events         | HTML     | valid      | scout |
| King Coalition calendar         | HTML     | valid      | scout |
| MSCR sign-up dates              | HTML     | valid      | scout |
| Alliant Energy Center events    | HTML     | valid      | scout |
| City neighborhood grants        | HTML     | valid      | scout |
| The Wonders of Physics          | HTML     | valid      | scout |

Older lists ([content-marketing guideline](../docs/guidelines/content-marketing.md)) named
madison.com, Capital Times, Channel 3000, Dane County and the City planning page as RSS feeds. On
2026-10-24 none of them was a feed an agent may read: madison.com redirects automated readers to
a paid bot gateway (`tollbit.madison.com`), the Capital Times feed failed, the Channel 3000 URL is
a page, and the county and city pages have no feed link.

## The daily pilot

Four sources, all free, public and needing no key:

1. **City meetings, Legistar** (official civic). Structured JSON with stable IDs
   (`EventId`), modification times and an agenda status that shows cancellations. Example: on
   2026-10-24 the 2026-11-03 Board of Health meeting showed as Cancelled, "Rescheduled to
   10/28/2026", with the new meeting listed separately. Always query a date window: unfiltered
   results include placeholder meetings dated up to 2050.
2. **Pinney Library events** (local activities). The library publishes iCalendar feeds for
   subscription, per branch and per age group, with UIDs and modification times. Pinney is the
   branch nearest the area. The feed also holds past items and system-wide closures, so keep only
   future events. The all-events file was too long for the check tool to read to its current
   items; Pinney's Book Discussion feed, from the same generator, was read whole and lists events
   to 2026-12-15 (for example Silent Book Club, 2026-11-17, UID `f893db74…`). The collector's
   first run (#272) confirms a future event in the all-events feed.
3. **City legislation, Legistar** (official civic). Items changed since the last run. Keep only
   those that name a place in the area ([coverage](coverage.md)); match the text on our side,
   because the API's text filter returned a server error.
4. **Madison365** (local media). Standard RSS with a guid on every item. Low share of local
   items: none of the 10 items on 2026-10-24 named the area, so it tests the relevance filter.

Spectrum News 1 is valid but mostly statewide, and its dates aren't in standard RSS format; it
waits for after the pilot.

## Corrections the agents must respect

**Alder district: 16, not 17.** The content-marketing guideline said District 17 in two rows
until #339 corrected it. The City says District 16 (Alder Sean O'Brien) covers "from South Stoughton Road to the
city's edge, and from Reston Heights to Owl Creek", while District 17 (Alder Sabrina V. Madison)
is the northeast corner with Sandburg, East Towne Mall and Reindahl Park
([City of Madison, 2025-08-19](https://www.cityofmadison.com/news/2025-08-19/from-council-to-community-meet-your-eastside-and-northside-alders);
[alder district maps, Feb 2026](https://www.cityofmadison.com/council/council-members/alder-district-maps);
[District 16](https://www.cityofmadison.com/council/district16)). The rest of the repo already
says District 16.

**Schools differed between documents.** The guideline listed Kennedy Elementary, O'Keefe Middle
and East High until #339 replaced the list with the MMSD lookup. MMSD assigns schools by address and
offers a lookup, [Find Your School](https://webapp1.madison.k12.wi.us/webapp1/find_your_school/)
([attendance areas](https://www.madison.k12.wi.us/about/why-mmsd/attendance-area-highlights));
it spells the middle school "O'Keeffe". No primary source in the repo shows one set of schools for
every home, so agents never state which school serves "the neighborhood": they link the lookup
instead. Also #339.

**The boundary.** The City lists Sprecher East among its neighborhood organizations, with its
area on the City's map
([organizations](https://www.cityofmadison.com/dpced/planning/neighborhoods/organizations),
NA_ID 146). The site describes it as I-94 to the north, Door Creek Park to the east, Sprecher Road
to the west and Cottage Grove Road to the south. That matches the eastern half of the City's
[Sprecher Neighborhood Development Plan](https://www.cityofmadison.com/dpced/planning/documents/Sprecher%20NDP_2012.pdf)
area (I-90 to Door Creek valley, I-94 to Cottage Grove Road, bisected by Sprecher Road), which is
partly in the Town of Blooming Grove. [coverage.md](coverage.md) holds the working definition.

## The 2026-11-10 sweep (#1001)

A hand sweep found the sources above marked `pending`. Each entry in `sources.yaml` records what
was seen that day and the issue that finishes its hand check (#993 to #998). None is polled, and
no parser exists yet: those belong to the same issues. The police incident reports feed was the first
to be finished (#993, below). Madison Parks events (already listed) got
its new observation, and City Legistar (already `valid`) got a note: contract awards and
resolutions are where a physical project's paper trail turns up.

**Not checked.** The sweep read the pages, not their robots.txt files, so these entries carry no
`robots` check, and a source that needs one (`direct-then-playwright`) can't get it until a hand
check records it. Both open questions were settled on 2026-11-26 ([#994](#road-closure-and-traffic-change-sources-994)):
511 Wisconsin needs a developer key, and the Road Closures layer's live address is known but it holds nothing after 2021.

**Discovery only.** The Visit Madison guide is a secondary roundup: use it to find events, then
confirm each with its organizer ([coverage](coverage.md), "Review passes").

**Not readable by automation.** The public library's event search page disallows automated
reading (keep the iCalendar source above). United Way's volunteer listings refused an automated
read, so their terms need a hand check (#998). Nextdoor and Facebook need a login, so resident
reports from them reach the Scout only through the owner.

## The police incident reports feed (#993)

Hand check on **2026-11-25**, from the City's own pages. It is `valid`, daily, rank 9, and every
item is a safety item that waits for a person ([coverage](coverage.md), "Review passes").

- **robots.txt.** `https://www.cityofmadison.com/robots.txt` has three groups, all for every
  crawler, and none names `/feed`, `/police` or the incident reports; there is no `Crawl-delay`.
  The feed's path is allowed.
- **Terms.** The City's [Conditions and Use](https://www.cityofmadison.com/policy/conditions) says
  that, unless stated otherwise, data on the website is public information and "generally
  available to copy or distribute", with the City's logos and images excepted, and it says nothing
  about automated reading. Its [data policy](https://www.cityofmadison.com/policy/data) is
  informational and sets no reuse condition. We read the feed once a day, logged out, and use no
  image; we summarize facts and link, never republish.
- **The feed.** RSS 2.0 with a `link`, `guid` and `pubDate` on every item and no `ttl` or
  `lastBuildDate`. The incident reports page does not link to it. The `guid` ends in the time of the
  last update, so it changes when a report does: the report's page link is the item's id, so an
  update reaches the editor as a change to a known item.
- **Cadence.** The City posts a few reports a week (the page's first screen spanned 2026-10-29
  to 2026-11-21, with a long archive behind it), and the feed gives no refresh interval: one read
  a day is enough.
- **What an item holds.** The description begins with the place and a comma. Of the 81 items in the
  feed when it was checked (2026-11-25), 46 began with a block ("2800 block Curry Pkwy"), 21 with an
  intersection or a bare street ("Mineral Point Rd. at S. Gammon Rd.", "S. Blair St.") and 14 with
  "UPDATE:" and no place, because the feed replaces an updated report's description. The parser
  reads the leading place when it is short, of street characters and holds a street type; a block
  is placed by the boundary, while an intersection or a bare street has no house number, so the
  locator is sent nothing and the area's words stand (a house number is never followed directly by a connector word or "blocks", which keeps routes and exits
  from being sent; other prose after a route number can still be read as text with a street type, which is public item
  text and never resident data; the parser reads plural street types, so all 21 are read). The report's page adds the incident type, a
  case number, the block address, an approximate map point, when it was published and last
  updated, and the tip line (the Madison Area Crime Stoppers line and the department's
  non-emergency line). There is no district field. The parser is `runner/lib/incidents.mjs`; the
  City's boundary places a block ([coverage](coverage.md), check 2), so `area.yaml` holds no list of
  street names.
- **First run.** All 81 items, back about a year, are new on the first run;
  the model stages take a few per run, newest first ([#1483](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1483)).
- **Limits.** The feed is a lead: the runner reads the report page and gives its text to verify before an item
  is considered, and the City makes no guarantee that its pages are accurate or complete.

## Road closure and traffic change sources (#994)

Hand checks on **2026-11-26**, with a plain GET and each site's robots.txt, no browser. Result: one
source is `valid` and polled, one is `invalid`, one stays `pending` until the owner gets a key.

- **City street and lane closure news: `valid`, daily, rank 15.** The City news list filtered to
  its Street & Lane Closures category (`https://www.cityofmadison.com/news?category=1031`): 20
  posts a page, about two months of closures, in the same markup as City news, so it uses the same
  parser. The City renamed Traffic Engineering to Mobility & Infrastructure; its own news page
  (`/traffic-engineering/news`, now `/mobility/news`) lists the same posts but answered 403 once the
  category was added, so this list is the one read. robots.txt
  (`https://www.cityofmadison.com/robots.txt`, checked 2026-11-26) names only `/search`, `/admin`,
  `/user`, `/node/add`, `/comment/reply` and file paths: `/news` is allowed, and there is no
  `Crawl-delay`. Terms are as for the police feed above (Conditions and Use, data policy). No feed
  exists (the `/news/feed` and `/mobility/news/feed` addresses answer 404).
- **Why every closure goes to verify.** The list cuts each post off before its detour. The County
  Highway T closure at Felland Road (posted 2026-10-19, closed 2026-10-26 to 2026-10-30) names
  Felland Road and County Highway T in the list, and the detour over Sprecher Road, Milwaukee
  Street and N Thompson Drive only on the post's page. A word match on the list text would have
  dropped it, so no closure is dropped by code (a handful in 14 days), verify reads the
  post's page for the closed road, the detour and both dates, and curate rejects a closure
  elsewhere in the city or one that has ended (`evals/verify-closure.yaml`,
  `evals/curate-closure.yaml`). `area.yaml` needed no new word: the boundary roads and the detour
  streets are already in it.
- **Dates.** The list gives a posted time, not the closure's dates, which are in the post's text
  and often past the cut. The scout candidate has no start or end of its own, as with every news
  post; verify reads both from the page and never guesses a date.
- **Road Closures open-data layer: `invalid`.** The live service is
  `Public/OPEN_DATA_TE/MapServer/14` on `maps.cityofmadison.com` (no key; the same data is
  `Traffic/Road_Closures` layer 4). It holds 693 closures and the newest by end date is
  2021-12-16; its Full Closure and Future Closure layers return none. The City calls it "current and
  future road closures", but it hasn't been added to since 2021, so it can't show a closure now. The
  registry says to re-check it at the monthly pass and to prefer it over page parsing once it is
  current again.
- **511 Wisconsin events API: `pending`.** The developer page says the REST API "requires a developer
  key", from a registered 511WI account, at 10 calls every 60 seconds, under a developer access
  agreement. robots.txt (`https://511wi.gov/robots.txt`, checked 2026-11-26) disallows `/my511/`,
  `/map/map*/`, `/list/getdata/`, `/eventdetails/` and `/error/` and names no API path. The key and
  the agreement are the owner's to give (#997), so nothing is collected yet.
- **Official alerts.** The City's email lists (`https://www.cityofmadison.com/contact/email-lists`)
  include Transportation lists such as Road Construction, and a Blooming Grove list. A subscription
  needs an email address, so it is the owner's to make; the daily read does not depend on it.

## Wider local sources (#1850)

Hand checks on **2026-12-12**, with a plain GET and each site's robots.txt, no browser, after the
owner approved widening the sources the same day: family, neighborhood and community events across
Madison and nearby, official events, a few standouts around town, and no single venue leaned on
([coverage](coverage.md#range-of-events)). Each entry in `sources.yaml` records its access, robots
check and what it can prove.

- **Event APIs.** The Madison Children's Museum, the Children's Theater of Madison, the Aldo
  Leopold Nature Center and the Clean Lakes Alliance all publish WordPress "The Events Calendar"
  JSON (`/wp-json/tribe/events/v1/events`, windowed by `start_date` and `end_date`), and the
  Henry Vilas Zoo an iCalendar export. Organizer pages: each proves its own events. Most items are
  routine programs or the group's own committees, which the relevance rules keep out. The runner
  has no parser for this JSON yet, so the scheduled scout reads them.
- **Official pages.** Dane County Parks events, Dane County press releases (robots.txt now
  disallows only `/Account`, so it is `valid`; the email subscription page needs a County login and
  stays out), Monona Terrace's public events, the Village of Cottage Grove's agenda center (meetings
  only, kept when an agenda touches the area) and the City of Sun Prairie's community events pages.
  The two CivicPlus sites disallow their RSS and iCal paths for every agent and their calendar for
  named AI crawlers, so only the agenda center and the event pages, allowed for every agent, are
  read.
- **Media, secondary.** Isthmus's RSS (polled by the runner at a low rank; its events calendar
  answered a Cloudflare block) and WORT's RSS (its weekly event picks and City meeting preview are
  leads). WORT's robots.txt refuses only named training crawlers and signals reference use. Neither
  proves a fact alone.
- **Restricted.** Olbrich Botanical Gardens and MMSD answer a Cloudflare challenge on every page,
  and Visit Madison's events page an Akamai 403; Overture was already restricted. Each is recorded
  with its reason and never got around.
- **The Farmers' Market.** The winter market at Garver Feed Mill has its own entry; the holiday
  market entry stays as it was.
- **Kept out, as recommended on #1850:** the State Journal and The Capital Times (a paid bot
  gateway and terms against automated collection), Channel 3000 (an empty feed), WKOW (a stale
  feed), NBC15 (terms forbid AI agents), and the Wisconsin Examiner, WPR and UW News (little about
  the area).
- **Newsletters** need an email address, so they wait for the scout's mailbox (#1423, #1166); the
  sign-up pages are listed there. Nothing was subscribed to.

## Around town and openings to apply (#2200)

Hand checks on **2026-12-29**, one plain GET each of robots.txt, the page and any terms page, under a
name that says it is an AI agent. All six are `valid` for the scheduled scout. What each may
prove, and what stays out, is in its entry in `sources.yaml`.

- **Venues and organizers:** Garver Feed Mill, the King Coalition, the Alliant Energy Center and the
  Wonders of Physics. Rule 4's monthly limits hold across all of them
  ([coverage](coverage.md#relevance-rules)).
- **Openings to apply:** MSCR's sign-up dates and the City's neighborhood grants. A grant is public
  money, so it always waits for the owner, and its entry says so (`waitsForOwner`, below).
- **The library feed was checked again, and one point stays open.** Its robots.txt lets agents read
  the calendar feed, except the crawlers it names, Anthropic's ClaudeBot among them. It signals
  reference use and no training. It also defines a signal for putting content into an AI model
  (`ai-input`) but doesn't set it, which by its own terms neither grants nor restricts that.
  - The daily runner reads under its own name, which is allowed.
  - The scheduled scout is allowed by the letter as far as known. The name it sends is unverified.
    Anthropic describes [Claude-User](https://support.claude.com/en/articles/8896518), which the file
    doesn't name, as answering a person's request, and a schedule stretches that.
  - If the scout is ever seen as a barred crawler, it stops reading the feed. The search page stays
    out for everyone.

## Trust: reach is not trust

Two questions are kept apart. **Reach** is whether an agent may read a page: any public page the
scout finds may be read, logged out and with robots.txt honored, never past a login, paywall or
bot gateway, and never on a social network ([fetching](fetching.md), "Hard nos"). **Trust** is what a
page may prove once it is read. The scout decides trust after reading, from the page itself, not
from a list of approved sites. The daily runner is unchanged: it still polls only `valid` entries
in `sources.yaml`.

| Tier      | What qualifies                                                 | What it may prove                                                                                                                   |
| --------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Official  | A government body's own domain, speaking for itself            | A fact on its own, as `official` in the registry                                                                                    |
| Organizer | The organizer's own site or page for its own event or service  | Its own details (what it is, when, where); a fact about a venue or host body it does not speak for needs that body's page           |
| Secondary | Everything else: media, aggregators, listings, a post about it | Nothing alone. A fact needs a second source from a higher tier, or it is left out or attributed to that report (`unverified-claim`) |

Judge the page, not the name: an address that looks official but is not the body's own domain is
secondary, and a tracking or per-recipient link is never a source to publish (use the page it
leads to). When two tiers disagree, the higher tier wins and the difference is reported. The tiers map onto the registry's `reliability`: official is `official`; an organizer's page is
`community` unless the organizer is a government body or established outlet; a secondary page is
`established-media` at best. A source
the scout trusts as official or organizer for one fact is not thereby `valid` for polling: that
still takes the hand check above.

**A source whose items always wait for the owner** (#2232) says `waitsForOwner: true` in its entry,
whatever its `reliability`. The site's publish rule then holds every link at its locations, whatever
source an item names, and leaves it out of the trusted list, so no automatic path can publish its
items; the reviewer's `money` or `politics` mark is no longer the only thing that keeps them back.
Use it for a source whose every item is sensitive, such as public money. It doesn't change what the
runner's gate holds, which is `safety.yaml`'s list.

## Out of scope

Nextdoor, Facebook groups and pages, X and other social or login-gated sources are not collected
automatically, and nobody's personal login is used to read them. They stay out until access is
approved in its own issue. The same goes for paid gateways (madison.com), bot gateways (Olbrich,
MMSD, Visit Madison's calendar), pages behind a login (Dane County's press subscriptions) and pages
whose robots rules disallow automated reading.

## Next

- **#272**, the daily read-only collector for the pilot sources, is blocked by this issue and by
  #141 (Payload jobs). It reads `sources.yaml`, keeps a cursor per source, and dedupes on each
  source's ID (`EventId`, UID, guid) plus a content hash.
- The prompts, coverage policy, schemas and eval set that use this registry are described in
  [README.md](README.md) (#337).
- **Page parsing approved (#352):** Parks events and the District 16 blog are
  `direct-then-playwright`: public City pages, read logged out once a day, on paths robots.txt
  allows (checked 2026-10-24). A direct GET that day served both lists in the HTML, with item
  links (Parks: Bat Fest, 2026-10-24; blog: newest post 2026-10-06), so no browser was needed.
  Parks became `valid` in #995 (below).
- **HTML parsers (#390, 2026-10-27):** the District 16 blog, City news, the City's public
  information meetings and WisDOT's I-39/90/94 meetings page have no feed, so each has a parser
  for its own list markup (`runner/lib/html.mjs`, with trimmed copies of each page in
  `runner/test/pages/`). All four are `valid` and polled once a day; robots.txt allows each path
  (checked 2026-10-27). City news is citywide, so only releases that name the area go on to a
  model.
- **Notes from the 2026-10-24 checks** (kept here, out of `sources.yaml`'s line budget): none of
  the first 8 Parks events (October 24 to 29) was at Door Creek Park or Elvehjem Sanctuary;
  Pinney's Book Discussion feed held 8 events, 5 of them from 2026-10-15 to 2026-12-15; Spectrum's
  feed uses custom elements, such as `<section>` and `<ticker>`, outside the RSS 2.0 namespace.
- **Park and community sources (#995, 2026-11-26):** hand checks with a plain GET and each
  robots.txt, no browser. Now polled once a day, each with a parser in `runner/lib/html.mjs`:
  Madison Parks events (two list pages, 11 events; a Door Creek Park event on 2027-01-22 was 8
  weeks out, past the old two-week window), the Greater Madison MPO events (same layout as the
  City's public information meetings), District 3's weekly roundup (same layout as the District 16
  blog; only a post that names the area goes on), and the Door Creek Park winter status, now on
  the City's ski and ice skating pages because `/parks/doorcreek` redirects to a page with no
  status (a status other than "Closed for Season" becomes one item for the winter; the tag text of
  an open place is not seen yet, so re-check on the first open day). Still `pending`, each with
  its reason in `sources.yaml`: the Farmers' Market holiday page and the Zoo lights page (running
  text, citywide at most; the Zoo's hours only come from a second named source, and its photos
  have no reuse terms) and the Cottage Grove Chamber calendar (a few lines of free text, outside
  the area). The library's event search page stays out: robots.txt disallows it, and its
  iCalendar feed is the library source. The City Parks event page's description can name a
  different place than its location field, so the parser reads the location field.
- Re-check every source at least once a month, and whenever one fails twice in a row.
