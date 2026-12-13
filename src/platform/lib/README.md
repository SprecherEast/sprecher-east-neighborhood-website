---
name: 'Shared kernel'
type: platform-area
summary: 'dates, money, page numbers, emails, chart rules, bill math.'
aliases: ['shared helpers', 'lib', 'bill share', 'message catalog']
relationships:
  [
    { 'type': 'depends-on', 'target': 'src/platform/payload/README.md' },
    { 'type': 'depends-on', 'target': 'src/platform/richtext/README.md' },
  ]
---

# Shared kernel

The small helpers and types every business area and the UI kit share (`src/platform/lib/`), the Shared kernel group of the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2). Nothing here calls React, Next.js, Payload or the network, and lint keeps it so (G6): it imports no Payload package, editor type or generated type. It still copies a few of Payload's stored shapes by convention, listed under Boundaries. The browser, an area's `domain/` and the proxy may all import it. It holds no CMS content; it holds the rules behind the numbers, dates, messages and limits the other notes name. Content shapes are our own types (`content.ts`, #1697): `ImageRef` holds only what the site reads of an image, and `RichTextValue` is opaque, carried by the core and read only by the [Rich-text adapter](../richtext/README.md); the [Payload adapter kit](../payload/README.md) builds both (`toImageRef`, `toRichTextValue`). Read next: the [Payload adapter kit](../payload/README.md) for the CMS side, [Platform services](../service/README.md) for email and the wrapper, and the business-area notes in the [knowledge index](../../../docs/knowledge/index.md) for the rules these helpers back.

## How the pieces link

- **One surface:** `index.ts` is what an area's `domain/` may import; `getURL.ts` is the one place the site address is read, so never prefix an upload URL by hand; `sha256.ts` stays out of it so a client never pulls in `node:crypto`.
- **Chart rules** (`chart/`) are the gate and the arithmetic behind [Charts and data displays](../ui/chart/README.md): `spec.ts` validates a chart and `issues.ts` reports what is wrong as plain data, shown as field errors in the editor and returned to an agent; `breakdown.ts`, `scale.ts`, `unitCells.ts`, `format.ts` and `table.ts` do the rest.
- **The message catalog** (`messages/`) is the one place a sentence a visitor reads is written, in whole sentences with `{blanks}`; the accounts and contact keys live in `messages/accounts.ts` and `messages/contact.ts` (decision 0017), the Google card's connect and disconnect messages among them (`accounts.google.*`, #1353).
- **The categorized trait of the shared content base** (`categorized.ts`, decision 0026 §1.7, #1778): categories belong to no area. `CategoryStore` is the read port an area's use cases take (categories by id, an id by exact slug, visitor reads only), implemented by the [Payload adapter kit](../payload/README.md)'s `payloadCategoryStore`. The base's declared data links (rule D2) name collection slugs and field paths, so they are kept beside that store in the adapter kit (`categoryLinks.ts`), not here. [Events](../../modules/events/README.md) uses the port; News, Site pages and AI agent access move onto it later.
- **Paging results and ids in the site's own words** (`paging.ts`, `itemId.ts`, decision 0026 §3.2, #1826): a listing's page is a `FeedPage` (`items`, `page`, `pageCount`, `total`, `pageSize`, `nextCursor`) and "Load more" gets a `FeedMore` (`items`, `nextCursor`, `total`), never Payload's `docs` or `totalDocs`; an item's id is `ItemId`, opaque text the core only hands back and compares, the same text the Content changed port announces for content listed by id. The [Payload adapter kit](../payload/README.md) translates both (`storedId.ts`); [Events](../../modules/events/README.md) and the categorized trait take `ItemId`, and both feeds, Events and News, return these results.
- **One safe part of an address** (`addressSegment.ts`, #838): `isAddressSegment` is the shape every slug has (letters, digits, `_` and `-`, as Payload formats one), so an address built from it can't climb out of its path or lead to another site; the slug field, the rename listener and the redirect follower all check it.
- **The Content changed port** (`contentChanged.ts`, decision 0026 §3.2, #1765): a CMS hook announces what changed (the area, the kind of content, the item and, after a published rename, the slug visitors knew; on a first publish or a rename, the item's id) and knows no address or framework; a listener may take the framework's request as a second argument and finish asynchronously, and `joinContentChanged` makes several listeners one (each hears the change even when an earlier one fails; the failures are thrown together after the last, #1670); each area names its kinds once (`domain/contentKind.ts`), and `contentKey` is the one key both sides use. The [Payload adapter kit](../payload/README.md) builds the hooks (`contentChangeHooks.ts`); the Next.js adapter at the app edge (`src/app/nextContentChanged.ts`), bound in `src/payload.config.ts`, turns each announcement into the pages and tags to refresh, and a renamed item's old address is also refreshed.
- **The Suggestion intake port** (`suggestions.ts`, decision 0026 §3.2, #1870): how AI agent access files a suggested event or post and acts on an item the owner names, without writing the area's tables. `SuggestionIntake` takes new items (`readBody`, `findStored`, `store`, `hold`), `ReviewDesk` acts on a named one (`read`, `publish`, `takeBack`, `saveDraft`) and `PublishedItems` answers the run log; `decisionRecord.ts` is the one definition of the decision record (`appendDecision`, `lastDecision`) every store keeps; `Suggestions` holds the three, and Events and News each bind one. One suite (`testing/suggestionsContract.ts`, with its desk part and shared kit beside it) holds every store to it, and `testing/inMemorySuggestions.ts` is the fake. Nothing calls it yet.
- **The Background tasks port** (`backgroundTasks.ts`, decision 0026 §3.2, #1835): `run(name, work)` hands off work, such as a notice email, to run once a use case's answer has gone out; a failure is logged under the name and never reaches the caller. A use case takes it as an argument, so it imports no Next.js; the adapter is `nextBackgroundTasks` in [Platform services](../service/README.md), bound by [Accounts](../../modules/accounts/README.md)' `server.ts` and `actions.ts`, and tests pass the queued double (`testing/queuedBackgroundTasks.ts`), which holds the work until the test runs it and notes each failure by name.
- **Periods two business areas share** are `retention.ts` and `linkLifetimes.ts` ([Contact forms](../../modules/contact/README.md), [Email verification](../../modules/verification/README.md)).
- **Libraries doing real work:** `zod` for the chart spec, and `clsx` and `tailwind-merge` for `cn`; nothing else, on purpose. `anchorId` writes its own address part (spaces to hyphens, only letters, digits, `_` and `-` kept, accents folded).

## Behaviors and events

- **`readLimitedBody`** reads a request's body as text, counting bytes as they arrive and answering `null` past the limit, so a body that states no length is cut off, not read in full (`readLimitedBody.ts`, #1501).
- **`isFromAnotherSite`** says a request began on another site (`Sec-Fetch-Site: cross-site`); the OAuth approval (`getViewer`) and the start of Connect Google ignore the session on such a request, whatever Payload's own check accepts (`fetchMetadata.ts`, #1597; `fetchMetadata.test.ts`).
- **`SlidingWindowCounter`** counts requests in memory, which is one process, and forgets its least recently used key past `maxKeys`; the key is the first `x-forwarded-for` entry, else `x-real-ip` (`slidingWindow.ts`, `clientIp.ts`, #118).
- **`relationId`** is the id of a relationship value, whether Payload gave the populated document or only its id, and `null` when there is none (`relationId.ts`, #1501; the older inline copies in other business areas are tracked for switching over).
- **`lexicalNodes.ts`** builds Lexical nodes as the editor stores them (paragraph, text, heading, link, block, root): one copy for the seed, the agents' picture rules and the in-memory test helper (#1671).
- **`humanCheck.ts`** is the shape of the robot check that sign-up and the contact form share (decision 0003); the verifier is in [Platform services](../service/README.md).
- **Banners** remember a visitor's closed ones in the browser only, with no personal data, and expire by moment, not calendar day (`dismissedBanners.ts`, `bannerExpiry.ts`, #814).

## Shared pieces it uses

- Nothing outside `src/platform/lib/` except what Boundaries lists; it is the bottom of the dependency order. Used by every area's `domain/`, the [Payload adapter kit](../payload/README.md) and the [UI kit](../ui/README.md).

## Rules and the tests that protect them

- **Dates are in the site's timezone:** the `SITE_TIMEZONE` environment variable (default `America/Chicago`, Central time) decides "today"; a day-only date is midnight UTC and shows in UTC; a calendar day written `yyyy-mm-dd` is a day, not an instant, so `formatDayLabel` and `formatDayShort` name it in UTC and no zone moves it (`timezone.ts`, `formatDateTime.ts`; `timezone.test.ts`, `formatDateTime.test.ts`).
- **A property-tax bill is worked out in one place:** `billShare.ts` reads the home value a reader types (whole dollars, `$` and commas allowed, nothing else), multiplies it by each body's rate per $1,000, gives whole percents that add to 100 and exact shares for the bar, and takes a rate a body has not set from the year before, saying which. An empty rate or one not above zero is "not set", never zero, and a year with any rate unset has no shares of its own (#1018); the four bodies are named once (`BILL_BODY_NAMES`, #1160) (`billShare.test.ts`).
- **A breakdown can be scaled to a typed value:** every amount is multiplied by a factor, shares unchanged, in whole dollars unless the whole is under $100, the areas adding exactly to the scaled whole and a piece never exceeding its area (largest remainder) (`chart/scale.ts`, #1020; `chart/scale.test.ts`).
- **A chart passes one gate:** limits shared with the editor's block fields; a `breakdown` has up to seven areas (its ramp; other charts take six parts), and its square value is not needed when `hideSquares` leaves the grid out (`chart/spec.ts`, `chart/breakdown.ts`, #866, #943; `chart/spec.test.ts`, `chart/breakdown.test.ts`, `chart/issues.test.ts`).
- **A money field is typed as the reader writes it:** digits grouped by commas after a dollar sign, cents cut, the caret kept; a leading zero is dropped except while deleting (`money.ts`, #1035, #1172; `money.test.ts`).
- **`cn` joins class names** and lets a later Tailwind class win; it knows `bg-hatch` is a background image and that `text-fine` and `text-list-row` are sizes, so they stay beside a text colour (`cn.ts`, #662, #1002, #1163; `cn.test.ts`).
- **Messages throw on a missing value** and durations come in words in whole minutes (`messages/message.ts`, `formatDuration.ts`; `messages/message.test.ts`, `messages/catalog.test.ts`, `formatDuration.test.ts`).
- **One address is one record:** `parseEmailAddress` trims and lowercases; link tokens are stored as hashes (`sha256Hex`), so a database copy holds no working link (`emailAddress.ts`, `sha256.ts`; `emailAddress.test.ts`).
- **Only Google's keyless embed pages pass** as a map address; `getMediaUrl` strips the site origin so uploads read as local files; a focal point becomes a CSS `object-position`, the centre when unset (`googleMapsEmbed.ts`, `getMediaUrl.ts`, `focalPoint.ts`, #1013; `googleMapsEmbed.test.ts`, `getMediaUrl.test.ts`, `focalPoint.test.ts`).
- **Email layout takes fixed paragraphs only,** escaped, with inline colors (`emailLayout.ts`, decision 0004; `emailLayout.test.ts`).
- **A fact says how sure it is:** `confirmed`, `estimate` or `unknown` (`certainty.ts`, #509; `certainty.test.ts`). **A title has one longest length** (`TITLE_MAX_LENGTH` in `contentLimits.ts`, #633). A listing's highest page number is `MAX_PAGE` (`paging.ts`); a chart's limits are `CHART_LIMITS` (`chart/spec.ts`).
- **Every categories store behaves alike:** one contract suite (`testing/categoryStoreContract.ts`) runs against the in-memory fake (`testing/inMemoryCategoryStore.test.ts`) and the Payload store (`src/platform/payload/categoryStore.test.ts`); the declared data links are checked by the scan's own tests (`scripts/knowledge-map/dataLinks.test.mjs`, `dataLinks.config.test.mjs`).
- **Work handed off waits for the test to run it:** the queued Background tasks double runs nothing until `runAll`, runs work queued while running, and notes a failure by name without throwing (`testing/queuedBackgroundTasks.test.ts`, #1835).
- **The permission rules** (`permissions.ts`, `viewer.ts`, #1857): `PERMISSIONS` lists the roles that may `administer`, `editContent` and `suggestContent`; `roleMay` answers for a role (none, or an unknown value, may do nothing), `isStaffRole` for untyped data, and `may` for a `Viewer` (who is asking, or `null`). Tests: `permissions.test.ts`.
- Cursors and paging: `cursor.test.ts`, `paging.test.ts`; review-queue rules: `reviewQueue.test.ts`; retention cutoffs: `retention.test.ts`; limits: `slidingWindow.test.ts`; bounded bodies: `readLimitedBody.test.ts`.

## Boundaries

- **May rely on:** its own files and `zod`; today also `clsx` and `tailwind-merge` (for `cn`) and `node:crypto` (for `sha256.ts`). The model is [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2, rule G6 in §2.1).
- **Must not rely on:** Payload, Next.js, React, generated types, another platform folder, any business area or the app shell. Lint enforces that it imports no area, app shell, other platform folder or root file under `src/`, and that no file in it, tests included, imports a Payload package, the editor's types or the generated types, even as a type (#1697); Next.js and React are not checked yet (G6 is P in §2).
- **To remove** (planned, 0026 §3.1, items by number; items 1 and 2, Payload's types in `content.ts` and `slugify` in `anchorId.ts`, are done, #1697): Payload's stored shapes copied by convention, not import, in `relationId.ts`, `ACCOUNTS_COLLECTION` in `roles.ts` and `lexicalNodes.ts` (3); the styling helper `cn`, planned to move to the design system (4); `node:crypto` in `sha256.ts` (7). Item 3 is why the front matter lists `depends-on` the [Payload adapter kit](../payload/README.md) and the [Rich-text adapter](../richtext/README.md): no import shows it, and those shapes are planned to move to those two.

## Decisions

[0003](../../../docs/architecture/decisions/0003-turnstile-robot-check.md), [0004](../../../docs/architecture/decisions/0004-email-through-smtp.md), [0014](../../../docs/architecture/decisions/0014-cursor-paging-for-load-more.md), [0017](../../../docs/architecture/decisions/0017-one-message-catalog.md).

## Known gaps

None known.
