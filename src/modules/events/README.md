---
name: 'Events'
type: module
summary: 'calendar, listings, this week, official meetings.'
aliases: ['calendar']
relationships: [{ 'type': 'depends-on', 'target': 'src/modules/news/README.md' }]
---

# Events

The neighborhood calendar: the `events` collection, its listings and pages, and the "this week" block for CMS pages. In the CMS: `events` (drafts, scheduled publish, review-queue fields, an optional title band photo) and the `eventsThisWeek` block; not in the CMS: the upcoming and past rules, the paging and the filter row. Fields, access and hooks: [events content type](../../../docs/reference/content-types/events.md) (build it with `npm run docs:generate`); the screens: [screens reference](../../../docs/reference/routes.md).

## Screens

| Screen       | Route                                                                            | Data comes from                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All events   | `/events`                                                                        | `events`, upcoming and past, first page of each (`src/app/(frontend)/events/(index)/page.tsx`)                                                                               |
| Category     | `/events/category/[category]`                                                    | `events` in one `categories` doc (`.../(index)/category/[category]/page.tsx`)                                                                                                |
| Filter row   | above both                                                                       | `categories` that have published events, with counts (`application/findEventFilterMenu.ts`); title and intro are hardcoded in `(index)/layout.tsx`                           |
| Paged lists  | `/events/list/[scope]/[page]`, `/events/category/[category]/list/[scope]/[page]` | `events`; the no-JavaScript "Load more" target (`ui/EventListPage.tsx`)                                                                                                      |
| Event        | `/events/[slug]`                                                                 | `events` by slug, the latest draft in draft mode (`getEventBySlug` in `server.ts`); the "Cancelled" text and the "More events" box are hardcoded in `events/[slug]/page.tsx` |
| This week    | block on any CMS page                                                            | the `eventsThisWeek` block's rows, then `events` (`application/findEventsThisWeek.ts`); joined in `src/app/(frontend)/[slug]/pageBlocks.tsx`                                 |
| Sidebar list | event and post pages                                                             | next 3 upcoming events, same-day ones by id as in the listings (`application/findUpcomingEvents.ts`); joined in `posts/[slug]/page.tsx`                                      |

## How the pieces link

- **Categories are the shared content base's** (record 1.7): the collection sits in [News](../news/README.md)'s folder today. Events reads them only through the kernel's categorized trait (`CategoryStore` in `src/platform/lib/categorized.ts`, bound in `data/adapter.ts` to the [Payload adapter kit](../../platform/payload/README.md)'s `payloadCategoryStore`), and the event's `categories` field is a data link the content base declares (`DATA_LINKS` in `src/platform/payload/categoryLinks.ts`, #1778), as is the "this week" block's row category, which Site pages' layout stores (#1828); the cards' category titles still come from Payload populating that declared link. News owns the search index both feed (`src/payload.config.ts`, `searchPlugin`); the post page shows the events sidebar.
- **[Site pages](../site/README.md):** the "this week" block sits in a page, and an event save refreshes every CMS page; the proxy sends `/events?category=x` to the category page and 404s malformed slugs (`src/proxy.ts`, decision 0015).
- **[AI agent access](../agents/README.md)** is the usual source of suggested events: the review-queue fields come from the [Payload adapter kit](../../platform/payload/README.md) (`cms/events.ts` via `holdSuggestions`).
- **Rich text:** an event's text uses the [Rich-text adapter](../../platform/richtext/README.md) blocks (banner, figure and the editorial blocks) and its width rule; the title band photo is the shared `backdrop` group (`src/platform/payload/bandBackdrop.ts`, #1024).
- **Libraries doing real work:** Payload's search and jobs; schema.org `Event` data is made by `ui/eventJsonLd.ts`.

## Behaviors and events

- **A save refreshes the right pages:** a published event's save, an unpublish or a delete refreshes its page, `/events`, every category and list page, `/` and all CMS pages and expires the `events` and `events-sitemap` tags; a draft refreshes nothing. The collection's hooks only announce the change through the Content changed port (`EVENT_CONTENT` in `domain/contentKind.ts`, `cms/events.ts`); the Next.js adapter at the app edge refreshes the pages (`src/app/nextContentChanged.ts`, #1765). Renaming a published event still refreshes only its new address (#838).
- **Events can be scheduled to publish or unpublish** (`schedulePublish` in `src/platform/payload/contentCollection.ts`), run by Payload's jobs inside the app; event pages re-render every 10 minutes (`revalidate = 600`, decision 0011).
- **"Load more" asks for what follows the last item** by an opaque bookmark (`domain/bookmark.ts`), not a page number; its action accepts only a known scope, a valid bookmark and an existing category slug (`data/queries.ts`, `actions.ts`, decision 0014).
- **Events created by agents or non-staff are `suggested` drafts** with a source name and an http(s) link; staff publishing approves them; agents cannot update, and publish only a new event the publish rule allows (#1502, decision 0024: `submitSuggestion` with the rule's ticket, recorded as `approved`) (`cms/events.ts`, `src/platform/payload/reviewQueue.ts`).
- **The event page** has a plain title band and category, a metadata bar (`eventByline`: date with time, place with format), the whole `heroImage` as the first thing in the article column, and emits schema.org `Event` data (`ui/eventHeader.tsx`, `ui/eventJsonLd.ts`, #1002, #1013); Admin has Live Preview and a preview link from the draft.

## Shared pieces it uses

- Collection helpers from `src/platform/payload/`: `contentCollection`, `draftContentAccess`, `reviewQueue`, `seoTab`, `keyset`, `published`, `contentChangeHooks`; the Content changed port from the kernel (`src/platform/lib/contentChanged.ts`), bound to the collection in `src/payload.config.ts`.
- Kit and layout: `Card`, `Badge`, `LoadMore.client`, `PageHeader`, `ArticlePage`, `CardGrid`; the site timezone from `src/platform/lib/timezone.ts`.
- Where it meets other business areas (decision 0008): pages in `src/app/`, `pageBlocks.tsx` for the block, `src/payload.config.ts` for the collection, block and search.

## Rules and the tests that protect them

- **The read port's contract tests are the proof that Events stands apart from Payload** (decision 0026 §3.2, #1777): one suite, `testing/eventStoreContract.ts` (cases in `testing/contract/`), runs against the in-memory fake (`testing/inMemoryEventStore.test.ts`) and the Payload adapter (`data/eventStore.test.ts`), and no case names the store. It holds both to: only events a visitor may see (a draft never, a published event as published while a newer edit waits), their order, dates as the admin saves them (noon UTC) and exactly on the bounds (midnight UTC on the cut-off, a window's start and end) against the site timezone, paging (an empty listing, a page past the last), and a slug no visible event has. The categories they read are held to the categorized trait's own contract (`src/platform/lib/testing/categoryStoreContract.ts`, #1778). The use-case tests run on the fakes.
- **Upcoming means dated today or later in the site timezone (`SITE_TIMEZONE`, see [Shared kernel](../../platform/lib/README.md));** past means before today, dates are day-only. Upcoming lists run soonest first, 12 a page; past lists newest first, 9 a page, events on the same day by id (`domain/scope.ts`, `data/scope.ts`; `data/scope.test.ts`, `domain/scope.test.ts`, the contract tests).
- **Cursor paging skips and repeats nothing** when events change (`data/queries.keyset.test.ts`).
- **Only published events show; cancelled ones stay** listed, counted, in "Load more" and the sidebar and openable, marked cancelled, with no register button (`data/listing.ts`; the contract tests). A past event's page has no register button and says "This event has passed."; a cancelled one says only that it is cancelled; today's keeps its button (`isPastEvent`; `src/app/(frontend)/events/[slug]/page.test.tsx`, #1012).
- **An event with `officialBody` is an official meeting** (the bodies, City of Madison and Dane County, are `OFFICIAL_BODIES` in `domain/officialMeetings.ts`): labelled wherever it shows, with the body's `https://` agenda link on its page and the body as organizer in structured data; an agenda link that is not `https://` is refused (`domain/officialMeetings.ts`, `ui/OfficialAgenda.tsx`; `domain/officialMeetings.test.ts`).
- **The "this week" strip:** a row is `all`, `official` or one category; a window of 1 to 31 days (default 7) from today; at most 4 rows, 1 to 6 events each; empty rows are hidden, and with none left it shows a message (`domain/thisWeek.ts`, `data/thisWeek.ts`; `domain/thisWeek.test.ts`, `application/findEventsThisWeek.test.ts`, `data/mappers.thisWeek.test.ts`, the contract tests).
- **A title band photo with no crop for a screen size uses the nearest crop that is set;** none set keeps the plain band (`src/platform/payload/bandBackdrop.ts`, `src/platform/ui/BandBackdrop.tsx`, #1024).
- **Every event states a place:** the venue name, else the address; "Online" for a virtual event (the editor hides its venue fields); "Location to be confirmed" when an in-person or hybrid event has none. The map link is the editor's `mapsUrl`, else a Google Maps search of the address (`domain/place.ts`, `domain/maps.ts`, #873; `domain/place.test.ts`, `ui/EventCard.test.tsx`, `ui/eventHeader.test.tsx`).
- **Category filters are pages, not query strings,** and counts and "Load more" keep the filter (`data/queries.filter.test.ts`, `domain/filters.test.ts`, `domain/filterMenu.test.ts`, `application/listings.test.ts`, `actions.test.ts`; `src/proxy.test.ts`). A save announces the right change (`cms/events.test.ts`), and the refresh names only routes that exist (`src/app/nextContentChanged.test.ts`); suggestions are held (`src/payload.config.reviewQueue.test.ts`).

## Boundaries

- Entry files: `index.ts` (types and pure rules, safe for the proxy and clients), `server.ts` (the composition root: it binds the use cases to the Payload adapter and exports them, with the components; React's per-request memo and Next.js's draft mode live here), `cms.ts` (collection and block, never server-only).
- **The read port** (`domain/ports.ts`, `EventStore`) is what the use cases ask of a store, in their own terms: events a visitor may see, with no draft or status field, no Payload filter, sort or depth, and paging by an opaque bookmark. The Payload adapter implements it in `data/` (the queries, and the mappers as a thin translator), and `data/adapter.ts` is the one `data/` file the entry files may import. It exports one value, `eventsAdapter`, typed `EventsAdapter` from the ports: the visitor's store, the editor's preview store (`EventPreviewStore`, picked in `server.ts` in draft mode), the content base's categories (`CategoryStore`, which the filter row and "Load more" read) and the "this week" block translator; lint and the scan refuse any other export. The use cases import nothing from `data/`, `testing/`, React, Next.js or `server-only`; lint holds Events to L3, L4 and L12 with no exceptions: no Events file may sit in the lint baseline (`PORTED_AREAS` in `scripts/architecture/vocabulary.mjs`, `scripts/architecture/lint-baseline.mjs`, `scripts/architecture/lint-ported.test.mjs`, `scripts/knowledge-map/adapterExports.mjs`). Layers: `domain/`, `application/`, `data/`, `cms/`, `ui/`; no other business area is imported (`eslint.boundaries.config.mjs`).
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Which of these lint enforces today is marked in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2 (E enforced, B enforced with a baseline, P partly, N new); the rest is planned.
- **To remove** (planned, [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §3.1, items by number): Kernel content types in domain files (item 5); AI agent access writing suggestions straight into `events` (23), planned to be replaced by a suggestion-intake contract Events publishes.

## Decisions

[0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0011](../../../docs/architecture/decisions/0011-scheduled-publishing-runner.md), [0013](../../../docs/architecture/decisions/0013-cms-content-through-mappers.md), [0014](../../../docs/architecture/decisions/0014-cursor-paging-for-load-more.md), [0015](../../../docs/architecture/decisions/0015-event-filters-as-pages.md).

## Known gaps

- `featured` is unused: its description promises prominence on the home page, but no page, query or mapper reads it. Only `cms/events.ts` and the seed set it; the generated types and migrations also mention it.
- The filter row counts read every published event's category ids; fine for a small calendar (`data/categories.ts`).
