# 0027: Revising a live item on the owner's word: a draft revision beside the live version

- **Date:** 2026-12-11
- **Status:** Proposed; amended by [0032](0032-standing-permission-daily-run.md), point 8: two small fixes to a live item need no word in chat. It becomes Accepted when the owner has had a real revision drafted and published through the Claude connection, end to end.
- **Issues and PRs:** #1488, #1943, #1848, #2189, #2208, #2256, #2285; builds on #1659 and #1671 (decision 0025, `publishItem` and `setPictures`), #1499 (scopes) and #1501 (OAuth sign-in, decision 0023). Supersedes, in part, point 1 of decision 0025 and the content-agent role first planned on #1488 and #552.

## Context

Live posts and events go stale: last year's prices, an event's registration link that moved. The
owner wants his AI tool to fix them, with each change going live only on his word. Summary of his
decisions, recorded on #1488: an agent's edit to a live item is saved as a draft and the live
version stays as it is until he approves it (2026-12-02, voice, relayed); site content goes through
the Sprecher East connector only, a missing capability is added to the connector rather than done in
a browser, and the edit follows the pattern of `publishItem` and `setPictures`: a tool on his OAuth
connection, named by collection, id and exact title (2026-12-08, chat). Pictures come only from the
approved library through `setPictures` (2026-12-02, chat, recorded on #1671), and nothing here is for
scheduled scouts or API keys.

The plan first written on #1488 (a content-agent role with its own key and a hook forcing its saves
to drafts, for posts, events and pages) is replaced by that pattern: a key has no person behind its
calls, so a key-run job never edits live content.

## What we considered

- **Native:** Payload's drafts do exactly what is needed. An update with `draft: true` on a
  published document saves a new draft version and leaves the published row untouched; publishing
  then makes the latest draft live, as Publish in Admin does. Used as it is.
- **Official plugin:** the MCP plugin's collection `update` would allow any field, `_status`
  included, and many documents at once (`where`). Not offered to any client.
- **Third party:** nothing applies; this is a site rule over Payload's drafts. No package.
- **A role and key that edit drafts (the first plan):** refused by the decisions above.

## Decision

1. **`draftRevision`, for OAuth with `publish` only,** like `publishItem` and `setPictures`: an API
   key is never offered it, whatever its scopes, and a call is a `403`; the scope and credential are
   checked before the tool runs and again inside it.
2. **One live item, named by collection, id and its exact live title.** The item must be live and
   have nothing pending on it but a revision these tools drafted and nobody saved since (every save
   adds a version that carries `publishDecision` forward, so a staff draft or a later staff save
   ends it; an unreadable version history refuses). Anything else gets one answer and nothing changes.
   **A pending revision is never added to silently (#2208):** a call on an item that has one is
   refused, naming the fields that revision changes, unless it sends `addToPending: true`. Before, a
   second call added to it and answered only its own fields, so an earlier change nobody had approved
   could go live with it (security review of #2217). Refusing by default was chosen over a flag that
   asks for the refusal, which protects only a caller who remembers it. Every answer also has
   `differsFromLive`, each field in which the revision differs from the live version, by its stored
   name (`content`, `meta.title`), compared on the whole stored item and read back after the save; it
   is null when that read fails, since the revision is saved by then. A new title or card text brings
   its search and link-preview text with it (point 5), so those are named too.
   **It saves only over the version it read (#2208):** the desk's `saveDraft` takes that version, as
   `publish` and `takeBack` do, and answers `stale` when another came since; the call is then refused,
   as it is when the latest version can't be told.
3. **Only named fields change:** title, card text (a post's search-engine description, an event's
   description), the body as Markdown through the same converter and tag checks as
   `submitSuggestion`, an event's day and times from `startsAt`, `endsAt` and `allDay`, and an
   event's `registrationUrl` (an `http(s)` address, or null to take it off) and `locationType`
   (#2256, below), and a post's last current day, `activeUntil` (#2189, below), and the rates of its
   tax bill, `billRates` (#2285, below). The schema is strict,
   so `_status`, review fields, slugs, categories, authors and every other field are refused; only
   `posts` and `events` are named; one id, never a `where`. An argument the tool does not define is
   dropped by the MCP server before the handler, as for every tool.
   **Replace links (#1943):** a list of `{ from, to, text? }` changes only the links of the current
   text whose address is exactly `from`, wherever they sit: an editor link node (`fields.url`, its
   words the node's text) or a block's `linkUrl` with its `linkLabel`. Every other node is saved as
   it was, so a text holding blocks Markdown can't express can be fixed without sending it again. A
   `from` that matches nothing refuses the whole call, naming its position, and changes nothing.
   `to` is a full `http(s)` address or a site path, by the one rule for link addresses
   (`isLinkAddress`: no script, protocol-relative or backslash form, no spaces); at most 20 per call;
   not together with `bodyMarkdown`. It takes the same scope, connection, title and pending-revision
   rules as every other change; the decision line names `replaceLinks`.
   **One link of several (#2208):** with `words`, the link's current words, only the one link with
   that address and exactly those words changes; none or several refuse the call. Without `words`,
   every link with the address changes, as before.
   **Exact words (#2208):** `replaceText`, at most 10 `{ from, to }` of one line and 200 characters
   each, changes a few words of the current text, a price for example, in the text and in the fields
   of a block that hold words. The words must be there exactly once as a reader sees the text:
   formatting, links and blocks are all counted, so one of two is never changed by chance. Words that
   run across formatting or into a link, are a link's own, or are only part of a longer word or number
   (`$5` in `$50`, `can` in `can’t`, a letter without its accent, half an emoji) are refused, as is a change that would make, break or rename a `[picture: name]`
   line. Quotes and spaces are taken as they are; control characters, line breaks and new words the same
   as the old ones are refused. The new words are plain text. It needs the owner's
   word, always: it is not one of the two small fixes of 0032. A headless Lexical editor was not used
   for it: it writes every node again and doesn't reach a block's own fields.
   **A post's last current day (#2189):** summary of the owner's request (2026-12-28, voice): dated
   news leaves the News list once it is over, its address kept. `activeUntil` sets the day #1817
   added, or clears it with null, on a live post, checked and refused as `submitSuggestion` does (here `null` on an event is refused too); it
   is drafted and published like every other change.
   **How people take part in an event (#2256):** `locationType` is `in-person`, `virtual` or `hybrid`,
   the values the event's own field stores (`src/platform/lib/eventLocation.ts`), and can't be
   cleared. A filed event has the field's default, `in-person`, so an online event's page said so until
   staff changed it in Admin. It needs the owner's word, always: it is not one of the two small fixes
   of 0032. A virtual event's page header and card say Online whatever place is stored. The place is
   left as it is, and the page's Location panel still shows a stored one (#2260).
   **A tax bill's rates (#2285):** `billRates` sets the rates of one budget year in the tax bill of a
   post's text, the sources listed for that year, and, with a null `note`, takes off the word that marks the year's
   rates as not final. The bodies set their rates at different times. A new body was no way to add
   them: the `<FactTabs>` tag carries a bill's years and rates but not its row titles, notes and
   notices, so those would be lost. Only what is named in that one row changes; every other node is saved as it was. The rates
   keep the block's own limits (above zero, at most 100), and a source's address follows the one rule
   for link addresses. It adds no year and no bill: those stay with staff in Admin. A text with no bill
   or several, a year that isn't there once, and a call that would change nothing are refused. It needs
   the owner's word, always: it is not one of the two small fixes of 0032.
4. **A body may not drop what Markdown can't rebuild:** a new body is refused when the current text
   holds a picture or block (a chart, tabs, an uploaded picture) the new one lacks. A library picture
   is kept when the new text has its `[picture: name]` line: the server puts it back there with the
   media it had. A picture goes in once, at the first line for it; a later line for the same
   picture is taken out (#1848). A picture can only take the place of a paragraph of its own at
   the top level, so a new text with a `[picture: name]` line beside other words (in the same
   paragraph, or after a hard break) or in a list, a heading or a block is refused (#1848), asking
   for the line on its own with a blank line before and after. A picture an older `setPictures`
   placed at two lines counts as kept once, so such a text can still be revised. **Nothing goes live with a picture line in its text:** `publishItem`
   refuses, on both paths, while any `[picture: name]` line is left anywhere in the text, so a line
   is never published as text. Each of these answers names a step that works: `setPictures`, the
   text sent again with `draftRevision` on a revision, or staff in Admin (`draftRevision` keeps a
   waiting line as a picture to keep, so taking it out there is refused).
5. **Search and preview text stay in step:** a new title also becomes the SEO title, and an event's
   new card text also becomes its link-preview description, when that text was empty or the same as
   the old one (the SEO tab's Generate button copies it); one staff wrote on purpose stays.
   **A moved start takes the end with it** (#1848): a new start with no end moves the stored end by
   as much, so the event keeps its length, as a calendar moves an event, and its end never comes
   before its start; the length is kept on the site's clock, so a daylight-saving change doesn't
   stretch or shrink it. An event has one date, so an end that would fall after midnight, moved or
   given in `endsAt`, is refused rather than dropped, and the answer names `endsAt` (before
   midnight, or `null` for no end time). Keeping an end on the next day would need a second date on
   events, which no other change asked for. When the stored times don't give the length (staff typed a time that can't be read, or the
   end isn't after the start), the call is refused and asks for `endsAt` with `startsAt`; an
   `endsAt` before its `startsAt` is refused. Moving the end was chosen over refusing a start past
   the stored end: it keeps the length and needs no second call in the common case.
6. **The live version stays up.** The server writes the revision as a draft version only (no user on
   the write, after the rules decide), so an agent's own update stays refused by collection access
   and `holdSuggestions`. Its line in `publishDecision` names the agent account, the time and the
   fields changed.
7. **`publishItem` makes a pending revision live** when the owner names it by the revision's own
   title (this extends 0025 point 1); the review status is left as it is, so staff content stays
   staff content, and the run it came from (`sourceRunId`) is not overwritten. That publish is
   recorded as a revision going live, never as a publish on request, so `unpublishItem` never takes
   a live item down because its revision went live.
8. **`setPictures` works on a pending revision too,** saved as a draft version the same way; with an
   empty list a revision gets the live cover and the live link-preview picture back.

## Consequences

- He fixes a live item by naming it in chat; a wrong call changes at most one item's draft, which
  nobody sees until he names it for `publishItem`. After it goes live, staff restore the earlier
  version in Admin; no tool takes a revision back.
- **What only words hold,** as in 0025: the server can't tell his chat from a scheduled run or from
  content his AI tool read on the same OAuth connection. The tool description, the run's own
  instructions and his AI tool's confirmation rules hold that line.
- **A read-then-write window,** as in 0025, is down to the write itself for `draftRevision` (#2208): a
  staff save landing after the store has checked the version is not seen, since the database runs
  without transactions; `setPictures` still has the wider one.
- **Scheduled publishing, a known gap:** posts and events can be scheduled to publish in Admin
  (decision 0011). A publish staff scheduled on a live item would make a pending revision live
  without the owner's word. It is unlikely, since a revision is refused while a staff draft is
  pending, and the job's target can't be read reliably from its stored input to refuse it here.
- **A correction in a block can be too long for its field:** a draft doesn't check a block field's
  length, so `publishItem` refuses it instead, and the live version stays as it was.
- **Field gaps:** an event's place (its name and address) and map link, a cancellation and categories are not editable
  here; staff change them in Admin. Adding one is a change to this record.
- The migration adds only the plugin's key box for the tool, which keys never use; no scope changes,
  since the Claude client already holds `publish`.

## Links

#1488, #1659, #1671, #1499, #1501, #1846; decisions [0023](0023-mcp-oauth-sign-in.md),
[0025](0025-publish-on-owners-word.md); [agent access](../agent-access.md#revising-a-live-item-on-the-owners-word-draftrevision),
[security: access](../../guidelines/security-access.md).
