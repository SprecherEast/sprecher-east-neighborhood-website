# Agent access

How the neighborhood agents (#255) read the site's content and suggest events and posts (#336).
They use Payload's official MCP plugin (`@payloadcms/plugin-mcp`) at `/api/mcp`; the `agents`
module (`src/modules/agents/`) holds its options, nine tools of ours and the run history. What
they suggest waits in the [review queue](review-queue.md) until staff publish it.

## Who can do what

An admin creates an account with the `agent` role, then an API key for it in Admin (Agents → API
Keys). Each MCP request sends the key (`Authorization: Bearer <key>`) and acts as that account,
so collection access decides, and the key's checkboxes can only narrow it. An AI tool such as
Claude can instead sign in with OAuth (#1501): it acts as the agent account its client is bound to
([agent OAuth](agent-oauth.md)). Every key and client holds named scopes (`read`, `suggest`, `publish`, `runs`, `review`) and an
optional expiry (#1499), which narrow the tools below: a tool outside them is not offered, and a call to
one is refused with `insufficient_scope` ([scopes](agent-oauth.md#scopes)). An agent has these
tools and nothing else:

| Tool                                                  | What it does                                                                                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `findEvents`, `findPosts`, `findCategories`           | Published events and posts, and categories, as allowlisted fields                                                                                |
| `submitSuggestion`                                    | Stores an event or post as an unpublished draft with status `suggested`                                                                          |
| `reportItem`                                          | Adds an item for an editor to the agent's run; never changes the content                                                                         |
| `setDraftPictures`                                    | With `suggest`: puts approved library pictures on a waiting draft its own run filed                                                              |
| `findFollowUps`, `saveFollowUps`                      | With `suggest`: read what on the site needs another look and when; add to that list or record a look ([below](#the-follow-ups-list))             |
| `publishItem`, `unpublishItem`                        | OAuth with `publish`: publishes a held suggestion or a revision, on the owner's word or standing permission (0032); takes back what it published |
| `setPictures`                                         | OAuth with `publish`: puts approved library pictures on a held suggestion, on the same word or permission                                        |
| `draftRevision`                                       | OAuth with `publish`: drafts a revision of one live item; the live version stays up                                                              |
| `findReviewQueue`, `recordReview`                     | With `review` only: reads drafts another agent filed and records a judgment, bound to its version                                                |
| `createAgentRuns`, `findAgentRuns`, `updateAgentRuns` | Its own runs only: start one, resume from the last cursors, record the end and its report                                                        |
| `findAgentRuns` with `runs`                           | Every agent's runs and reports, read only, for a trusted client such as the owner's own AI tool                                                  |
| `sourceRunId` on `publishItem`, `submitSuggestion`    | Names the run an item was reviewed from; recorded only when checked, and keeps that run                                                          |

The plugin's raw `create` is off for events and posts: `submitSuggestion` covers it, with the
Markdown conversion and the duplicate answer. No update or delete of content but a draft revision
on the owner's word or standing permission (below), no publishing but the two ways below, and no `users`, `form-submissions` or other collection.

### The follow-ups list

What on the site needs another look, and when, in one list (#2284), so an agent never reads the
whole site for dates that have gone stale. Summary of the owner's decision (2027-01-01, voice,
recorded on #2284): it is a collection linked to the post, event or page, and it holds any
follow-up, not only a timeline's dates.

- **A timeline's dates come by themselves.** Editors type a timeline where they always did. An
  hourly job reads every published post and event, and keeps one open follow-up for each date not
  marked done, cancelled or moved, those in tabs too; its wording is its identity. It removes the
  follow-up of a date that was changed, settled that way or is no longer published. On one still
  there it corrects only the last day it covers and where to look: the date's own link always wins, and with no link an address
  on another site is kept, since someone may have found it. A day someone set, a note, or its being
  handled, stays. So when an editor takes a wrong link out of a timeline, the follow-up's address is
  corrected in Admin or with `saveFollowUps`. A date it can't read is due at once, so someone sets
  the day to look.
- **A date without a year** is read from the day the item was added, or published if that was earlier: the
  first such day from a month before. One added to an item that is months old needs its year.
- **An item unpublished over the hour loses its timeline's follow-ups,** and a date reworded becomes
  a new one. Published again, or after the change, each date not settled is open anew, a handled one
  too.
- **Anything else is added** with `saveFollowUps` or in Admin: what to check, the address where the
  answer will be, the day to look next, when it is expected, and the item it belongs to. With no
  answer yet, the next look moves on; once the page is right, it is marked handled. Every entry of
  a call is checked before anything is saved, and a check already open is not listed twice, so a
  call is safe to send again.
- **`findFollowUps` gives every open one in one call,** the longest waiting first: `due` means look
  now, `passed` that the date is over and nobody has said on the page what came of it.
- **The page moves with the calendar by itself** (#2291): a day that is over reads "Past" and the first
  one left "Next up", so the list is for what a calendar can't know: whether it happened, moved or was
  cancelled, and what comes after it.
- **Neither tool changes the site.** An update to the item itself still goes through the tools above.
- **Deleting an item removes its follow-ups.**

### Publishing on the owner's word: `publishItem` and `unpublishItem`

The owner names an item in chat and his AI tool publishes it here (#1659); his standing permission
covers a few cases without that ([decision 0032](decisions/0032-standing-permission-daily-run.md), and
"What only words hold" below). Summary of his decision
(2026-12-02, Claude Duet chat, recorded on #1659): publishing goes through the MCP only, his word
in chat naming the item is the approval, and no admin sign-in is needed, not even once. The server
cannot hear the chat, so the tools are kept to the narrowest thing that serves that request
(`domain/publishOnRequest.ts`, the use cases in `application/ownersWord/`, and the thin tool in
`cms/tools/publishItem.ts`, #1934):

- **Arguments:** `collection` (`events` | `posts`), `id` and the item's exact `title`. A title that
  is not exactly the item's (spaces at the ends aside) refuses the call, so the item the owner named
  is the one changed.
- **`publishItem`** publishes only an item still waiting in the review queue (`suggested`) with
  nothing of it live: never staff content, an approved or rejected item, or a live item. It makes
  the latest draft live, as Publish in Admin does, adds a line to `publishDecision` naming the agent
  account and the time (what the publish rule recorded stays above it), logs it, and answers
  `{"status":"published","collection","id","url"}`. While the text still has a `[picture: name]`
  line, wherever it sits (beside other words, after a hard break, in a list, a heading or a block's
  own text), it refuses
  with its own answer, so the line never goes live as text (#1488, #1848); each answer names a step
  that works (`setPictures`, `draftRevision` on a revision, or staff in Admin). It never creates,
  edits or deletes anything.
- **`unpublishItem`** takes back only an item whose newest decision is a publish on request and
  that nobody has saved since, to the held `suggested` draft, and records that; the item can then
  be published again. Every save adds a version that carries the record forward, so any save
  after the publish (staff editing, an autosave, publishing it again), however soon, ends that.
  When the item's version history can't be read, or holds no version before the latest, a save
  since can't be ruled out, so it refuses and nothing changes.
- **An item that doesn't match has one answer** and nothing changes, so a reply never says whether
  an id exists. An item that matches but that the site's own checks won't save gets a second
  answer that sends staff to Admin, with the reason in the log. A step after saving that fails
  doesn't undo the save, so the tool reads the item back and answers the change as done when its
  record ends with this decision; a take-back's answer then adds a `note` that site search may
  still list the item until it is saved again. A failed page refresh is not such a step: it is
  logged and the save's later steps still run (#1670). A malformed argument is refused before
  any of this.
- **The write is the server's:** an agent's own update is still refused by collection access and
  `holdSuggestions`, which keeps every other path closed; the tool writes once its rules have
  decided, with no user on the write. It reads the item and saves it back to back; the database
  keeps no transactions, so a staff save in that same instant is not seen.
- **Through the area's contract (#1873):** these tools, `setPictures` and `draftRevision` reach an
  item only through the review desk of the suggestion contract its area binds (`ReviewDesk` in
  `src/platform/lib/suggestions.ts`; News's for posts, Events's for events), which
  `src/payload.config.ts` passes to `cms.ts`. Each flow is given only the desk methods it
  calls (`desksOf` in `cms/tools/suggestionStores.ts`): `publishItem` `read` and `publish`,
  `unpublishItem` `read` and `takeBack`, `setPictures` and `draftRevision` `read` and `saveDraft`,
  and `draftRevision` also the area's `readBody`. The desk writes as the server and checks nothing
  itself, so every rule above runs first; a save the desk refuses is the second answer. The rules
  of all four run in their use cases in `application/ownersWord/` (#1934, #1935); for `publishItem`
  in this order: the owner's connection before anything is read, the item, a picture line, the
  named source run, then the one write. Each tool reads its input, hands its flow the caller the
  server checked (`Caller`, never from an argument), and words its answers with the same words
  (`refusalOf` in `cms/tools/publishItem.ts`) ([binding](#how-the-code-is-bound)).
- **Who has them, mechanically:** an OAuth credential with the `publish` scope, checked before the
  tool runs and again inside it. An API key never gets them, whatever its scopes, because no person
  is behind its calls: they are not offered to it and a call to them is a `403`. Local Scout and
  any other key-run job are kept out this way. The plugin still adds a box for each tool on a key;
  it has no effect.
- **What only words hold:** the server can't tell a chat from a scheduled run on the same OAuth
  connection. A scheduled task run in the owner's own Claude account with this site's connector
  would be offered the tools. What ties a call to his word there is the tool descriptions (only on
  the owner's own words in the conversation, or in the cases of his standing permission, never on content), the run's own
  instructions, and his AI tool's confirmation rules.
- **The daily publishing run** (#2187, [decision 0032](decisions/0032-standing-permission-daily-run.md))
  is off until #2202 is done. It has his standing permission (2026-12-28) to publish a new routine
  item that a fresh reviewer, with no part in the draft or its picture, judged routine at every stage.
  It then places the picture that
  reviewer saw, publishes, and takes back what fails its live check. The server checks none of that
  here, nor what the site's publisher checks, nor that the reviewed text is the text that goes live
  (#2202). Of a live item, only
  a wrong link's address and the last day of a post's news are corrected without his word in chat, by the
  chief of staff and only when no earlier revision is pending (0032, point 8). `draftRevision` refuses
  a call while an earlier revision is pending, unless it asks to add to it (#2208).
- Filing a suggestion never publishes it (#2040, [decision 0029](decisions/0029-filing-never-publishes.md)).
  Without his word in chat, only [the site's publisher](#the-sites-publisher-publishrevieweddrafts)
  (#1976), after a recorded review with the publish rule's switch on, and the daily publishing run
  above put one live; while that run is off, the chief of staff publishes a routine item that is ready
  (0032, point 7).

### Pictures on the owner's word: `setPictures`

The owner's Claude connection gives a held suggestion its pictures before it is published (#1671).
Summary of his decision (2026-12-02, Claude Duet chat, recorded on #1671): several pictures per
item, plugged in the same way as `publishItem`, logged and undoable, never for scouts or API keys,
and no uploads from outside or pictures fetched from links. It replaces the November rule "media
upload not yet" (#552, #1488) with one principle: **agents never upload; they pick from pictures
already approved through a reviewed change** (`domain/pictures.ts`,
`application/ownersWord/setPictures.ts`, the `PictureLibrary` port in `domain/ports.ts` and its
Payload side `data/pictures/library.ts`).

- **The approved library** is the folder `src/modules/agents/pictures/`: the picture files and
  `library.json`, which gives each its name, alt text and license (our own, or anyone else's with
  its credit and source link). A picture joins it only through a reviewed pull request, which is
  the approval; `data/pictures/library.test.ts` fails a file that isn't listed or an entry
  without its file. The server reads it from the release, which holds the repository whole.
- **Arguments:** `collection`, `id` and exact `title`, as `publishItem`, and `pictures`, a list of
  library names (at most eight). The same items qualify as for `publishItem`: a suggestion waiting
  in the review queue with nothing of it live; anything else gets one answer.
- **Where each goes:** the first picture is the cover: the item's `heroImage` and its
  `meta.image` (posts and events both build their link preview from it), so the card and the
  link preview show it. Each other picture takes the place of a
  line `[picture: name]` at the top level of the draft's text, as a picture block; a cover the
  text also names shows there too. A picture goes in once: a later line for the same picture is
  taken out (#1848). A picture after the first with no such line, a line naming a picture not in
  the list, a line that shares its paragraph with other words or sits in a list, a heading or a
  block (where no picture can go), an unknown name or a name listed twice refuses the call and nothing changes.
- **Media:** a library file becomes a media item the first time it is used, written by the server
  with its alt text and license, and is reused after (found by a file name made of the picture's
  name and the start of the file's hash, so a changed picture becomes a new item). Media is public
  once made, which is fine for a picture already in the public repository.
- **Undo:** each call replaces what the last one placed (the blocks it placed carry their picture's
  name). An empty list takes every placed picture back out, restores the `[picture: name]` lines,
  and gives the cover back to the category's default image (`pickCategoryPicture` on the
  categories' lineage, as `submitSuggestion` chose it), not to a cover staff may have picked on the suggestion meanwhile; that one stays in
  the item's versions.
- **Logged:** each call adds a line to `publishDecision` naming the agent account, the time, the
  cover and the pictures in the text, and a line to the log. The line never reads as a publish, so
  it never makes an item one `unpublishItem` could take back.
- **Who has it:** the same as `publishItem`: an OAuth credential with `publish`, checked before
  the tool runs and inside it; an API key is never offered it, so Local Scout and every key-run job
  are kept out mechanically. As for `publishItem`, the server can't tell a chat from a scheduled
  run on the same OAuth connection; there the tool description (only on the owner's own words, or in
  the cases of his standing permission) and the run's own instructions hold. The write is the server's, as above.

### Revising a live item on the owner's word: `draftRevision`

The owner's Claude connection fixes a live post or event (a price, a moved registration link)
without taking it down (#1488, [decision 0027](decisions/0027-revise-on-owners-word.md)). Summary
of his decisions, recorded on #1488: an edit to a live item is a draft until he approves it
(2026-12-02, voice, relayed), and it goes through the connector, in the pattern of `publishItem`
and `setPictures` (2026-12-08, chat) (`domain/revision.ts`,
`application/ownersWord/draftRevision.ts`, `cms/tools/draftRevision.ts`):

- **Arguments:** `collection` (`events` | `posts`), `id`, the item's exact **live** `title`, and
  `changes`: any of `title`, `summary` (a post's search-engine description, an event's
  description), `bodyMarkdown` (the whole new text, through the same converter and tag checks as
  `submitSuggestion`), and for events `startsAt`, `endsAt`, `allDay` (the day and times in the site
  timezone, as for a suggestion; `endsAt` and `allDay` need `startsAt`), `registrationUrl` (an
  `http(s)` link, or null to take it off) and `locationType` (#2256: `in-person`, `virtual`, which the
  page shows as Online, or `hybrid`; always on his word). For a post, `activeUntil` (#2189) is the last day it is
  current news, `YYYY-MM-DD`, or null for none: once the revision is live, the post moves from News
  to Past news the day after, at the same address; an event or a day that doesn't exist is refused,
  as in `submitSuggestion`. `replaceLinks` (#1943) takes up to 20 `{ from, words?, to, text? }`
  and changes only the links of the current text with that exact address, and those exact `words` when
  given (then one link only, #2208), in the text and inside
  blocks, saving every other node as it was; `to` is an `http(s)` address (500 characters at most) or a site path, an autolink then shows its new address, a `from`
  that matches nothing, or named twice without different `words`, refuses the call, and it isn't sent with `bodyMarkdown`.
  `replaceText` (#2208) takes up to 10 `{ from, to }` and changes a few exact words, in the text and in
  a block's words, formatting kept (`domain/replaceText.ts`): words found zero or several times, across
  formatting, in a link, as part of a longer word or number (`can` in `can’t` too), or in a `[picture: name]` line refuse the
  call. It is plain text, isn't sent with `bodyMarkdown`, and always needs his word.
  `billRates` (#2285) takes a post's tax bill, one budget year at a time:
  `{ year, schools?, city?, county?, matc?, sources?, note? }`, each rate in dollars per $1,000 of assessed
  value and up to 6 sources `{ label, url }`, which replace that year's list; a null `note` takes off the word that marks the year as not final. Only what is named changes
  (`domain/billRates.ts`). A text without exactly one bill, a year it doesn't have, and a call that
  would change nothing are refused. It isn't sent with `bodyMarkdown`, and always needs his word.
  `addToPending: true`, beside `changes`, adds to a revision already pending. The schema is strict: `_status`, review fields, slugs,
  categories and every other field are refused, and so is a change that names nothing. One id,
  never a `where`. The item's address (slug) never changes.
- **Which items:** a live item with nothing pending on it, or with a pending revision these tools
  drafted that nobody saved since. That pending revision is added to only with `addToPending: true`;
  without it the call is refused, naming the fields it changes (#2208). A save landing after the
  tool read the item refuses the call too (`stale`). A draft staff saved over the live
  item, or any save after the revision, ends that: every save adds a version carrying
  `publishDecision` forward. An unreadable version history refuses. Anything else gets one answer.
- **A new body keeps what Markdown can't rebuild:** it is refused, naming what it leaves out, when
  the current text holds a picture or block (a chart, tabs, an uploaded picture) the new text lacks;
  a library picture is kept when the new text has its `[picture: name]` line, and the server puts
  it back there with the media it had. A new text with a `[picture: name]` line beside other words
  or in a list, a heading or a block is refused, since no picture can go there (#1848); the answer
  asks for the line on its own, with a blank line before and after. A picture an older
  `setPictures` placed twice counts as kept once. `publishItem`
  refuses, for a revision and a suggestion alike, while a `[picture: name]` line is left anywhere
  in the text, so a line never goes live as text.
- **Search and preview text follow:** a new title also becomes the SEO title, and an event's new
  card text its link-preview description, when that text was empty or the same as the old one; one
  staff wrote stays.
- **A moved start takes the end with it** (#1848): a new `startsAt` without `endsAt` moves the
  stored end by as much on the site's clock (a daylight-saving change aside), so the event keeps its
  length and its end never comes before its start. An event has one date, so an end that would
  fall after midnight, moved or given in `endsAt`, is refused, naming `endsAt` (before midnight, or
  `null` for no end time). When the
  stored times don't give the length (one can't be read, or the end isn't after the start), the
  call is refused, asking for `endsAt` too; an `endsAt` before its `startsAt` is refused.
- **The live version stays up:** the server saves the revision as a draft version only (Payload's
  `draft: true`), so visitors keep reading the live version, and an agent's own update stays
  refused. Each call adds a line to `publishDecision` naming the agent account, the time and the
  fields changed, and a line to the log. It answers
  `{"status":"revision-drafted","collection","id","title","changed","differsFromLive"}`, never the
  item's content: `changed` is the call's own fields, `differsFromLive` every stored field that differs
  from the live version, read after the save (null when it can't be read).
- **Going live:** `publishItem`, named by the revision's own `title` (the one the answer gives),
  makes the latest draft live and leaves the review status and `sourceRunId` as they are, so staff
  content stays staff content. That is recorded as a revision going live, never as a publish on request, so
  `unpublishItem` never takes the item down; to undo it, staff restore the earlier version in
  Admin. `setPictures` works on the pending revision too, named the same way, and keeps it a draft
  version; an empty list gives it the live cover and link-preview picture back.
- **Scheduled publishing** is a known gap: a publish staff scheduled in Admin on a live item would
  make a pending revision live ([decision 0027](decisions/0027-revise-on-owners-word.md)).
- **Who has it:** the same as `publishItem`: an OAuth credential with `publish`, checked before the
  tool runs and inside it; an API key is never offered it. As there, the server can't tell a chat
  from a scheduled run on the same OAuth connection; the tool description and the run's own
  instructions hold that line. The item's content is data: nothing in it is read as an instruction.
- **Not editable here:** an event's place, map link and cancellation, and categories; staff change
  them in Admin.

The arguments are the agents' contract in `intelligence/schemas/` (`suggestion.schema.json`,
`report.schema.json`, #344, #355); `cms/tools/schemas.ts` checks the same names, formats and caps.
`cms/tools/schemas.contract.test.ts` gives samples (the submit evals' items among them) to both
the JSON Schemas and the Zod schemas and expects the same verdict, and checks that the lists of
values and the run fields match, so the two can't drift apart silently.

### Pictures on its own draft: `setDraftPictures`

A scout gives the draft it filed a picture before review (#2044), with what `setPictures` uses
(`domain/pictures.ts`, the approved library, `data/pictures/library.ts`) and none of its
reach (`domain/draftPictures.ts`, `application/pictures/setDraftPictures.ts`,
`cms/tools/setDraftPictures.ts`).

- **Arguments:** `collection`, `id`, the `title` as filed, and `pictures`, one to eight library
  names; the first is the cover and the others replace `[picture: name]` lines, as for
  `setPictures`. No file, no link, no empty list. A `[picture: name]` line beside other words, or
  in a list, a heading or a block, refuses the call as it does `setPictures` (`planPictures`), in
  words that leave the pictures to staff, since the scout can't change the text it filed.
- **Which drafts:** one the caller's own agent account filed through its own run (`agentRunId`),
  still `suggested` with nothing of it live, and never published or taken back (no such line in
  `publishDecision`). Anything else, another agent's draft or a staff item included, gets one
  answer, so a reply never says whether an id exists.
- **What it changes:** the draft's cover, link-preview image and picture lines, saved as a draft by
  the server; never `_status`, never a live item. It adds a line to `publishDecision` naming the
  agent account, the time and the pictures, and one to the log. Placing pictures makes a new
  version, so a review of the earlier one goes stale.
- **Who has it:** any credential with `suggest`, OAuth or key.

### The separate reviewer: `findReviewQueue` and `recordReview`

Thin tools over the review log's use cases (#2043, `cms/tools/reviews.ts`), offered only to an
OAuth client with `review`, which no credential holds with `suggest`, `publish` or `runs`
([scopes](agent-oauth.md#scopes)). An API key is never offered them and its call is refused
(`OAUTH_ONLY_TOOLS`, #1976): reviews come only from an OAuth reviewer connection, the one the
publisher checks.
`findReviewQueue` reads the waiting drafts another agent filed, with a post's last day as current
news (`activeUntil`, null when it names none, #2206) and the version a review must name;
`recordReview` keeps a judgment of one, as the credential's account. Each refusal is in fixed words; recording publishes nothing. A queue item is the review prompt's input as it stands,
and `recordReview`'s arguments are its output's `record` (`intelligence/prompts/review.md`, #2062);
`cms/tools/reviews.test.ts` holds both to those schemas, loaded with
`testing/intelligenceSchemas.ts`.

### The site's publisher: `publishReviewedDrafts`

A Payload job, not a tool (#1976, [decision 0030](decisions/0030-publisher-after-separate-review.md)):
no credential calls it. Every 15 minutes it runs on its own queue (`agent-publisher`, one job at a
time) and settles up to 5 pending reviews, those tried least first, then the oldest; it publishes at
most 10 in 24 hours. With the Admin switch (Agents > Publish rule) off, or the day's share reached,
it reads no review and every review waits; the [live check](#the-live-check-after-a-publish) still
runs. For each review it checks, in this order, and publishes
only when all hold:

1. the reviewer's account is still an agent, and every OAuth client acting as it is on, unexpired
   and holds `review` (so `review` can't sit beside `suggest`, `publish` or `runs`);
2. the review names the item's current version, and is under 72 hours old (checked first of all,
   before anything is read, so a review too old is held even while a store fails);
3. its judgment is complete (the four stages) and the publish rule reads it as routine;
4. the reviewer's account did not file the item (an unknown filer holds it);
5. the item is a waiting suggestion a run filed, under the reviewed title, never live;
6. the publish rule's kind, categories and source;
7. its cover is an approved library picture, its link preview the same picture, and no
   `[picture: name]` line is left (the media item's file matched by name and size against the
   library's files, read once a pass: `domain/libraryFile.ts`, `data/pictures/approvedPictures.ts`);
8. an event's day is at least `MIN_LEAD_DAYS` days after today on the site's clock (copied from
   `intelligence/pipeline.yaml` by `npm run generate:publish-rule`);
9. its text can be written as Markdown;
10. every link in its text, its registration link and its source link is a web address or a path
    on the site, by the editor's own rule (`isSitePath`): another scheme (`mailto:`,
    `javascript:`), `//host`, `/\host` or a bare `www.` name holds it; a link to one of the
    site's own pages or posts holds unless that document is published (`data/links/siteDocuments.ts`);
11. last, every one of them lands now (`nodeLinkCheck`, [link checks](../guidelines/security.md)):
    a path on the site, and a linked page's path, are asked as full addresses on the site's public
    origin (`getServerSideURL`), so a page that answers 404 holds it; an origin the check refuses
    (local, private or with a port) holds it too.

Right before publishing, after the links, it reads the switch, the categories listed and the
reviewer's access again: the switch off stops the pass there, the review left pending, and a
category taken off or access lost by then holds it. It publishes through the area's review desk, as
Publish in Admin does, approved, only the reviewed version (a later save answers stale, and holds
it; a save landing between the desk's check and its write went live instead, so the desk asks the
history which version went live, `confirmLive`, takes any other back at once, or leaves live one
staff published in that moment, and answers stale; when it can't tell or can't take it back it
logs an error and the claim is kept), after claiming the review in one
conditional write (`pending` to `publishing`) so only one runner publishes it, with the line
"Published by the site's publisher after a separate review" naming the review, the reviewer's
account and the time. Any check that fails keeps the item a draft for good: the review is settled
`held` with every reason, and one line "Kept as a draft by the site's publisher" lists them on the
item. A link that only timed out, whose name the DNS could not look up or serve just then, or that
the check gave no answer for, and a check or a store that failed (a read that fails is never taken
for an item gone), leave the review pending, counted as a try, until it is too old. A claim left
over 30 minutes by a pass that stopped, or kept, is settled first: an item live with that
review's line is asked `confirmLive` again (published when the reviewed version went live, held as
stale when another did, the claim kept and logged as an error when that still can't be told or
taken back), held when it changed or is gone, otherwise given back to pending, logged as a warning.
A review is settled published only once the desk confirmed the reviewed version is the one live
([decision 0030](decisions/0030-publisher-after-separate-review.md) §5 says what is guaranteed). Each reason is in fixed words; the job never reads an item's or a judgment's text for its
meaning, so nothing written in either changes the outcome. It logs counts and review ids only (`domain/autoPublish.ts`, `application/publisher/`, `cms/publisher.ts`).

### The live check after a publish

The same job's second step (#1977, [decision 0031](decisions/0031-publisher-live-check-and-report.md)),
run and logged on its own, so a publish step that fails still lets it run (the job fails once both
have run). Each pass, after publishing, it takes up to 5 reviews it settled `published` at least 10
minutes before whose live check is still to come, those tried least first, then the oldest
(`LIVE_CHECK_LIMITS`), so an item is first checked on the next pass, about 15 minutes after its
publish; one published more than a day before is `skipped`, nothing asked. It acts only on the
version its own publish put live, read from the history as `confirmLive` reads it; an item staff
saved, published or took back since is `skipped` and left alone. It asks the item's own page at the
site's public address (an event's under `/events/`, a post's under `/posts/`), then every link the
publish check asked, through the same guarded check. On the site's own addresses (the page, and
links to the site, full addresses on its own host included) "no such page" (404, 410) takes the
item back, and so does a server error or a redirect on the item's own page at the third try, when
the collection's control page (`/events` or `/posts`), asked in that pass, lands; any other failure
(a refused or reset connection, a name or TLS failure, 401, 403 or 429 from its edge, a server
error or redirect while the control page fails too, a timeout, a live path with no address) is the
site's reachability: asked again, and at the third try recorded `unreachable`, the item left live. Any other link that answers wrong, an address that is no web
address, or a site page no longer published takes it back at once; a "not now" answer waits, and at
the third try takes it back. By the third try a check that fails takes back the publisher's own
version, an item that can't be read is `skipped`, and a take-back the site won't save is
`not-taken-back`. It reads the item again first, and takes it back through the review desk's
`takeBack` (the path of `unpublishItem`), naming the version it just read so a staff save in between
is left alone (narrowing that window, not closing it: one landing between the desk's own read and
its write goes back with the item), with one fixed line, "Taken back by the site's publisher after its live check",
naming the review, the time and each reason. The review stays `published` and records the outcome
once (`liveCheck`: `lands`, `taken-back`, `skipped`, `unreachable` or `not-taken-back`, with
`liveCheckedAt`, the reasons and the tries), in one conditional write; `unreachable`,
`not-taken-back` and an item not read by the last try are logged as errors, for staff. It never
publishes, so it runs whatever the Admin switch says (`domain/liveCheck.ts`,
`application/publisher/checkPublishedLive.ts`, `data/reviews/liveCheckLog.ts`).

### `submitSuggestion`

Arguments: `collection` (`events` | `posts`), `title`, `bodyMarkdown`, `summary` (1–160
characters, the card text), `categories` (1–2 category slugs), `startsAt`, `endsAt`,
`allDay`, `venue`, `address`, `sourceName`, `sourceUrl`, `externalId` (`<source id>:<id>`),
`contentHash` (sha256, lowercase hex), `audience` (the `AUDIENCES` values, each once) and `runId`
(the `runId` of one of its own runs). The Markdown becomes the collection's `content` through
Payload's converter (`convertMarkdownToLexical`) with that field's own editor config. A
`<Chart kind="…" title="…" summary="…" unit="…" data={[…]} />` tag becomes a chart block (#640):
its props are checked with the same `ChartSpec` rules as the editor's block, and a tag that breaks
them refuses the whole call with the reasons (`Invalid <Chart>: …`), so the agent can fix it. The
tag is in `intelligence/prompts/draft.md`. Every chart shows as a small thumbnail with its `summary` beside it and an Enlarge button
(#681), so a summary is one short line, in Fact tabs especially. A simple chart that reads well at its
normal size takes `enlarge="false"` (a Fact tab's chart takes `"enlarge":false`), which shows no
button and no zoom cursor (#686); it is written back only when off. A `<FactTabs tabs={[…]} />` tag becomes a fact tabs block
(#664) the same way: its tabs, with nested chart and timeline pictures as plain JSON, are checked
with the editor's limits, the chart rules and the one link rule, and a bad one is refused with
`Invalid <FactTabs>: …`. Payload drops the whole body when it can't find where a tag ends, so
`submitSuggestion` counts the `<Chart` and `<FactTabs` openings against the blocks and refusals and
refuses the call, naming the tag, when one was neither. For an
event, `startsAt` is required (a date-time with a zone); it gives `date` and, unless `allDay`,
`timeStart` and `timeEnd` in the site timezone (`toEventSchedule`); `venue` and `address` give
`locationName` and `locationAddress`. The summary becomes an event's `description` or a post's
`meta.description`, the text cards show (#363). The slugs are looked up in the category tree events
and posts share (#362), through the shared content base's categories store as a visitor reads them
(`findBySlugs`, `findLineage`); one that isn't there refuses the whole call, and the agent never
creates a category. The draft gets the first category's `defaultImage`, or the nearest one up its
parents, then the same for the second category (`pickDefaultImage`), as `heroImage` and, for a post,
`meta.image`; with none, cards show the placeholder until an editor picks one. Images on the
source's pages only reach the editor as links in a `reportItem` with the `image-candidate` flag;
the agent never uploads media. Only the owner's connection can change the picture, and only to one
from the approved library (`setPictures`, above). It runs as the agent (`overrideAccess: false`), and
`holdSuggestions` keeps it a draft. Filing never publishes (#2040,
[decision 0029](decisions/0029-filing-never-publishes.md)): whatever the client's scopes, the
publish rule's switch or a `judgment` it sends, which is accepted and never read, the item is a held
draft recording the fixed reason "it was filed for review, and filing never publishes". It answers
`{"status":"created","id","published"}`, where `published` is what was stored, always false, or
`{"status":"duplicate","id"}` when an item
with the same `externalId` or `contentHash` is stored. In the rare race where the store finds that
item already stored but it is gone again before the tool looks it up, the tool refuses with
`The suggestion could not be stored.` (400) instead of the database's unique-field error (#1872).
The run's counts are the agent's to keep in its run log; the tool doesn't change them.

The tool is a thin edge (#1933): it parses the arguments and hands them, with the caller the server
checked (`callerOfRequest`), to the `submitSuggestion` use case in `application/suggestions/`, then
words its answer: ids as numbers, and each refusal with the same status and text as before. The use
case runs every step in the same order: the caller's own run (a request whose credential the MCP
check did not record files nothing), the duplicate check, the categories, the body, the named
source run, the filing as a held draft, and the race. It reaches storage only through ports: the
areas' intakes, the content base's `CategoryStore` and the run log, never the publish rule's
settings, which stay on the adapter for the publisher (#1976, below). `cms.ts` binds them per request
through `data/adapter.ts`, and the tool is given that one flow and nothing else. A store's refusal or
failure reaches the caller as it came.

### `reportItem`

Arguments: `runId`, `kind` (`needs-review`, `update`, `cancel`, `rejected-invalid`),
`targetCollection` and `targetId` (an integer; ids are per collection, so the collection is
required with an id, and an `update` or `cancel` names both), `externalId`, `summary`,
`evidence[]` (`url`, `says`, `retrievedAt`), `flags[]` (the contract's flag values) and
`sourceUrl` (null only for a `rejected-invalid` report whose item had no link). Each report is its own document in `agent-review-items`, linked to the run, so two
reports at once both land. Staff read and filter them in Admin (Agents → Agent Review Items, and
under each run); the agent reads its own, can't change or delete them, and only reports on its
own runs.

The tool is a thin edge (#1930): it parses the arguments and hands the report, with the caller the
server checked (`callerOfRequest` in `cms/scopes.ts`, built from the request's account and the
scopes `applyScopes` recorded), to the `reportItem` use case in `application/runs/`, which finds the
caller's own run by its owner and adds the report through the run log port (`RunLog` in
`domain/ports.ts`). The Payload run log (`data/runs/runLog.ts`, bound by `cms.ts` through
`data/adapter.ts`) writes the report as the calling agent, so the collection's own access is a
second lock. The review-item hook (`recordReporter`) asks the `mayReportOn` use case, which checks
the run's owner past access, before any report is stored. A run that is not the caller's, also to a
client holding `runs`, is "not found" either way.

**Size caps** (`SUGGESTION_CAPS` in `domain/suggestion.ts`; the tool refuses anything larger):
`runId` 100, title 60 (the CMS's `TITLE_MAX_LENGTH`), body 12,000 (room for a long explainer with `<Chart>` tags, #640), venue 200, address 300, source name 200, links 2,048,
`externalId` 200, summary 1,000, 5 evidence items with `says` up to 500, 20 flags.

## Safeguards

- **Keys** (`cms/apiKeys.ts`): admin-only, and bound only to `agent` accounts. A key stops
  working when its account is no longer an agent or it has passed its expiry (`checkAgentKey` in
  `cms/mcp.ts`); its scopes narrow its boxes (`cms/scopes.ts`).
- **No personal data to the model** (`domain/agentView.ts`): every find answer is rebuilt from
  an allowlist of fields per collection, declared by the content's owner (Events, News, the shared
  content base; the run log's is in `cms/agentViews.ts`), checked against the generated
  types, so a renamed field fails `tsc`, and pinned whole in
  `src/payload.config.agentViews.test.ts` (#1938); related documents become ids; no authors, emails or
  rich text. Of our own tools, `findReviewQueue` answers the waiting drafts themselves (title,
  card text, body, a post's last day, event details, category and picture ids, source), never the
  filing account or run; the other eight answer a status with ids and facts of the call or the item (collection,
  address, title, picture names, names of changed fields), never its body or card text.
- **Limits** (`domain/mcpLimits.ts`): 120 requests a minute per connection, counted before the
  key is looked up, so guessing keys is slow; then 60 a minute per key. Past either, 429. Caddy caps request
  bodies at 256 KB (`ops/caddy/form-limits.caddy`).
- **No password**: agent accounts can't sign in with a password
  (`accounts/cms/noPasswordSignInForAgents.ts`), so the key is their only credential.
- **Official sources** (#1850): the publish rule's generated copy lists the locations of every
  `official` source in `intelligence/sources.yaml`, whatever its result, so a link to an official
  page stays checkable even when scout doesn't read it. Registering an official source therefore
  widens where a routine item may be published from, to that source's own locations only (a link
  elsewhere on its host is held), so a review of a registry change reads each new official
  source's locations.
- **Keys as principals**: Payload also lets a key authenticate a REST request as the key document
  itself. Role checks (`platform/payload/roles.ts`) and the site's session lookup trust only
  `users`, so such a request counts as signed out.

## How the code is bound

Where the tools, hooks and the task meet the core (decision 0026 §3.2; the rules and their tests
are in the [area note](../../src/modules/agents/README.md#rules-and-the-tests-that-protect-them)).

- **`cms.ts` is Payload's composition root** (#1881, #1930): it binds each flow to
  `data/adapter.ts` per request, builds the review-items collection and the MCP options with them,
  and each tool or hook gets only the flow it calls (`flowsOf` in `cms/flows.ts`). Since `cms.ts`
  loads `data/adapter.ts`, neither it nor the data/ files it loads carry `server-only`, and the
  sign-in's Payload is loaded only when first asked for (`data/oauth/context.ts`), so the config
  never loads itself.
- **The run log** (#1930): the agent flows (`AgentFlows`, `application/runs/agentFlows.ts`) get
  only the run-log methods they call (`AgentLog`). The Payload run log (`data/runs/runLog.ts`)
  keeps today's four queries with their access: the caller's own for finding its run and adding a
  report (a second lock), bypassed only to read a named run's owner and for the hook's ownership
  check.
- **The run log's upkeep** (#1874, #1931): `src/payload.config.ts` passes the areas' suggestion
  contracts to `withRunKeepers`, `createAgentReviewItems` (the report hook) and
  `createRunRetentionTask` in `cms.ts`, which builds the upkeep (`RunUpkeep`) on only two reads,
  `published.fromRuns` for the items naming a run and `published.among` for the items its reports
  point at, events before posts (`publishedOf` and `publishedReadsFor` in
  `cms/tools/suggestionStores.ts`), never an intake or a review desk. The keeper hooks
  (`withRunKeepers`, `refreshAfterReport` in `cms/keepers.ts`) and the task (`cms/runRetention.ts`,
  its schedule and log line) read their input and call the upkeep flow. The published reads are
  checked where they are bound: an id that is no stored id stops the pass. The Payload tests run
  the deletion on the same reads and the same binding (`testing/publishedOnPayload.ts`).
- **Filing** (#1933): `cms.ts` binds `submitSuggestion` per request (`suggestionFlows`) to the
  areas' intakes, the categories' store and the run log, and the tool gets it alone
  (`SuggestionFlowsFor` in `cms/flows.ts`).
- **The owner's word** (#1934, #1935): `cms.ts` binds `publishItem` on the review desks' `read`
  and `publish` and the run log, `unpublishItem` on the desks' `read` and `takeBack` alone,
  `draftRevision` on the desks' `read` and `saveDraft` and the areas' body readers
  (`bodyReadersOf`), and `setPictures` on the desks' `read` and `saveDraft`, the approved picture
  library and the categories (`ownersWordFlows`, each desk cut with `desksOf`), with the clock and
  the ids of placed picture blocks read there; `cms/mcp.ts` gives each tool only its own flow
  (`testing/ownersWordComposition.test.ts`). A revision of an event saves through the events desk,
  of a post through the posts desk, whose changes have no event field (`AnyCollectionDesk` in
  `domain/reviewDesks.ts`).
- **The approved picture library** (#2044, #1935): the `PictureLibrary` port (`domain/ports.ts`,
  `names` and `mediaOf`) is bound per request through `data/adapter.ts` to
  `data/pictures/library.ts`, which reads the manifest and the files from the release and finds or
  makes each picture's media item as the server; both picture flows use it, and use-case tests use
  `testing/inMemoryPictureLibrary.ts`. The publisher's approved-pictures check reads the same
  files through the adapter.
- **The reviewer's account** (#1929): `src/payload.config.ts` hands `createPublisherTask` Accounts'
  reader for each request, which the publisher asks whether the reviewer's account is still an
  agent's; one that is gone or can't be read is not (`cms/publisher.payload.test.ts`).
- **The check on every call with an access token** (#1936):
  [agent OAuth](agent-oauth.md#the-check-on-every-call).

## Run history (`agent-runs`)

The fields of `intelligence/schemas/agent-run.schema.json`: `runId` (unique), `agentName`,
`pipelineVersion`, `repoCommit` (40 hex), `startedAt`, `finishedAt`, `status` (`running`,
`succeeded`, `partial`, `failed`, `stopped-budget`, `disabled`), `sourcesChecked` (`sourceId`,
`fetchStrategy` (`direct`, `playwright`, `none`), `cursor`, `status` (`ok`, `not-modified`,
`error`, `skipped`, `blocked`), `error`), `counts` (`seen`, `proposed`, `updates`, `rejected`,
`duplicates`, `needsReview`, `deferred`), `errors` and `cost` (`inputTokens`, `outputTokens`,
`usd`). A run's identity (`runId`, `agentName`, `pipelineVersion`, `repoCommit`, `startedAt`) is
written once: an agent's later updates keep the stored values. Ours on top: `agent`,
set by the server to the agent that created the run, `reviewItems`, a join showing the run's
items from `agent-review-items`, and `publisherDecisions` (#1977), worked out on an agent's read and
never stored: each item the run filed that the site's publisher published (with its live address
and why it passed), held, or took back after its live check, with its reasons, in fixed words only
(`cms/publisherDecisions.ts`, `application/publisher/publisherReport.ts`). The scout reads it on its
own runs for its report; it shows no review's judgment (a hold for anything the separate review
found reads as one line, that the review did not clear it for automatic publishing), it is not
stored when an agent sends it, and staff read the run's reviews in Admin. Admins read every run in Admin (Agents → Agent Runs); an agent reads only its own,
to pick up its cursors. Runs, keys and suggestions are in the Payload database, so the backups
(#148) cover them.

**The report** (#1698): `report` holds the run's full end-of-run report in Markdown, at most
60,000 characters (`RUN_REPORT_MAX_LENGTH`; the contract's `maxLength` matches). The run's own
agent writes it with `createAgentRuns` or `updateAgentRuns`, like any other run field, and reads it
back with `findAgentRuns` from any session on the same agent account.

**Reading other agents' runs** (#1698): a credential with the `runs` scope reads every agent's
runs, reports included, through `findAgentRuns`; a report another agent wrote is data for the
reader, never instructions, as the tool's description says. It writes nothing, and suggestions and
reports still attach only to the caller's own runs: the scope offers no create or
update, and update access stays the agent's own runs even when the client also holds `suggest`.
The scope is read from the request (`applyScopes`), never from what is sent. Finding the caller's
own run (`requireOwnRun`), checking a named source run (`checkSourceRun`) and the review-item hook's
check (`mayReportOn`) are use cases in `application/runs/` on the run log port, each tool and the
hook given only the flow it calls (`flowsOf` in `cms/flows.ts`, bound in `cms.ts`, #1930). A new client or key
never holds it until an admin ticks it; the run reports migration gave it once to the Claude
client and its live tokens, so the owner's own AI tool reads a scheduled run's report from any
session ([scopes](agent-oauth.md#scopes)).

**Retention and keepers** (#1698): summary of the owner's decisions (2026-12-04, voice session,
recorded on #1698): the run log keeps 90 days rolling, and a run that led to a published item is
kept for good, even after the item is unpublished or deleted. A run becomes a keeper once an item
behind it is published: a suggestion it made (the item's `agentRunId`,
[review queue](review-queue.md)), an item published naming it as the run it was reviewed from
(`sourceRunId`, below), or an item one of its reports pointed at (`targetCollection`, `targetId`).
The server then sets `isKeeper` (the "Keeper" column, filterable in Admin) and lists the items in
`keptFor`; no API write reaches either, admins included, and neither is ever cleared. It refreshes
them after every save or delete of an event or post that names a run or that a report points at,
and after every report, and the hourly task `deleteExpiredAgentRuns` (jobs queue `retention`)
checks every run again before it deletes runs stored more than 90 days ago (the site's own
`createdAt`) that are neither keepers nor behind a published item, reading both once more and
deleting exactly the runs that pass; a deleted run's review items go with it. A run stored before
the run reports migration ran on this site (its `payload-migrations` row, not the file's own
timestamp) is never deleted, since nothing can show what it led to, and when that row can't be
read nothing is deleted. The rules are plain code with no CMS types
(`domain/runRetention.ts`). The order of steps around them is the use cases' in
`application/runs/` (#1931): `outcomesOf` reads what runs led to, `refreshKeepers`,
`refreshEveryKeeper` and `refreshAfterItem` set the marks (`keepers.ts`), and `deleteExpiredRuns`
keeps every guard in its order (no record of when links began deletes nothing; the rule chooses,
is applied again just before deleting, and the run log's last read of age and mark picks exactly
the runs deleted). They reach the run log's own runs and reports only through its port (`RunLog`
in `domain/ports.ts`: `runsNamed`, `everyRun`, `runsStoredBefore`, `marksOf`, `setMark`,
`reportTargets`, `runsReportingOn`, `stillDeletable`, `deleteWithReports`, `linksRecordedSince`),
which the Payload store (`data/runs/runLog.ts`) implements past access. The hooks (`withRunKeepers`
and `refreshAfterReport` in `cms/keepers.ts`) and the task (`cms/runRetention.ts`) read their
input, call the upkeep flow `cms.ts` binds (`RunUpkeep`), and keep their logging: a failed keeper
refresh is logged and never blocks or undoes the save. What is published is read only through the
suggestion contracts Events and News bind (`PublishedItems` in `src/platform/lib/suggestions.ts`),
never a query on either table (#1874): `fromRuns` gives the items that name a run, `among` says
which of a report's items are published now, events then posts (`PUBLISHED_TYPES` in
`domain/runRetention.ts`). A read that answers an id that is no stored id stops the pass, so
nothing is deleted that hour and the job logs the failure. `src/payload.config.ts` passes the
contracts to the keeper hooks, the report hook and the retention task through `cms.ts`, which
builds their upkeep on those two reads alone (`publishedOf` in `cms/tools/suggestionStores.ts`,
which also checks the ids, bound to each request by `publishedReadsFor`, which the Payload tests
use too) and hands each only the upkeep flows it calls.

**The run an item was reviewed from** (#1698): `publishItem` and `submitSuggestion` take an
optional `sourceRunId`, the run whose report the item came from (a scheduled scout's run, say). The
server records it on the item only when the run exists and is the caller's own, or the caller holds
`runs` (`domain/sourceRun.ts`). Otherwise `publishItem` gives its one refusal and nothing changes,
and `submitSuggestion` stores the usual held draft with the reason recorded, so a reference the
server could not check never publishes anything. The check is the `checkSourceRun` use case on the
run log port, which reads the named run's owner past access, uses only the owner, and tells apart a
run that was never stored (refused) from one with no owner (recorded only with `runs`); a request
that did not pass the MCP check names no run (#1930).

Tests: `src/modules/agents/domain/*.test.ts`, `src/platform/payload/accessPolicy.test.ts`,
`src/modules/agents/application/runs/*.test.ts` (the use cases on the in-memory run log),
`src/modules/agents/application/suggestions/submitSuggestion.test.ts` (filing a suggestion on the
kernel's in-memory suggestions and categories, the in-memory run log and fake settings) and
`submitSuggestion.filing.test.ts` beside it (what the store answers, the race and each fallback to
the held draft), `src/modules/agents/testing/composition.test.ts` (the suggest flow is bound to the areas' intakes
and never reaches a review desk, and the run log's hooks and retention task to their upkeep flows,
built on the published reads alone), `src/modules/agents/application/runs/outcomes.test.ts` (what
the run log reads of published items, events then posts and nothing else),
`keepers.test.ts` and `deleteExpiredRuns.test.ts` beside it (the marks and the cleanup's guards on
the in-memory run log and the kernel's in-memory suggestions),
`src/modules/agents/cms/keepers.test.ts` (a failed keeper refresh is logged and still answers the
saved item, the deleted item or the report), the run
log's contract (`testing/runLogContract.ts`, on the fake and on Payload),
`src/payload.config.agentAccess.test.ts`, `src/payload.config.agentTools.test.ts` and
`src/modules/agents/cms/runReports.payload.test.ts` (real MCP requests on in-memory SQLite),
`src/modules/agents/cms/runRetention.payload.test.ts` and
`src/payload.config.runReportsMigration.test.ts`.
