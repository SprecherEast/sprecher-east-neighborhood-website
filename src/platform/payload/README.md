---
name: 'Payload adapter kit'
type: platform-area
summary: 'roles, drafts, queue, jobs, link, site-address helpers, keyset paging.'
aliases: ['shared Payload code', 'review queue', 'access policy']
relationships: []
---

# Payload adapter kit

The helpers every collection is built from (`src/platform/payload/`): the Payload adapter kit of the Platform services group in the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.6), where Payload is allowed to live. The rules a business-area note states (staff see drafts, suggestions wait as drafts, publishes are scheduled) are defined here. In the CMS it supplies the `media` collection and the shared fields and access of the others; what each collection allows is on its page in the [content types](../../../docs/reference/content-types/README.md) (build it with `npm run docs:generate`). Pure helpers are in the [Shared kernel](../lib/README.md); email, the robot check, analytics, metadata and the service wrapper are in [Platform services](../service/README.md); what a preview copies is in [Preview copy](previewCopy/README.md).

## How the pieces link

- **Review queue:** `REVIEW_QUEUE_FIELDS` (source name and link, audience, review status, `externalId`, `contentHash`, and the staff-only `publishDecision`, `agentRunId` and `sourceRunId`, which no API write reaches, staff's included) are spread into events and posts. `holdSuggestions` sets `suggested` and a draft on a non-staff create, except a create carrying the publish rule's ticket for that item, which it publishes as `approved` (#1502, `publishTicket.ts`; the ticket also records the AI agent run the item came from, #1698), and staff publishing sets `approved`; Admin's Duplicate clears the status and both ids and keeps source and audience (`reviewQueue.ts`, `src/platform/lib/reviewQueue.ts`, `admin/SuggestionsFilter.tsx`).
- **Access:** `draftContentAccess` gives staff drafts and versions and everyone else published documents; `suggestibleContentAccess` (events, posts) also lets agents create, which `holdSuggestions` holds; `readVersions` is set because Payload's default lets any signed-in user read drafts (`draftContentAccess.ts`, #140). Role checks are in `roles.ts` over the list in `src/platform/lib/roles.ts`.
- **Drafts and SEO:** `draftVersions` (pages, posts, events) turns on autosave and scheduled publishing; FAQ and resources have plain drafts. `previewAdmin` builds the preview address from the slug (`generatePreviewPath.ts`). `seoTab` is the one SEO tab of pages, posts and events, stored under `meta` and read by `generateMeta` ([Platform services](../service/README.md)) (`contentCollection.ts`, `seoTab.ts`).
- **Addresses:** the link field stores a reference or a custom URL and a look; `resolveLink` is the one place it becomes an `href`, and `documentHref` the one place a document's address is written: pages at `/slug`, `home` at `/`, the rest under their collection (`link.ts`, `resolveLink.ts`, `documentHref.ts`).
- **Paging:** `keysetSort` and `afterCursor` order a listing by one date with the id as tie-break; `src/platform/lib/cursor.ts` encodes that pair as the opaque "Load more" cursor of events and news (`keyset.ts`, decision 0014).
- **Confirmer contract:** `emailConfirmer.ts` is what [Email verification](../../modules/verification/README.md) provides and [Contact forms](../../modules/contact/README.md) uses; `src/payload.config.ts` hands them over (decision 0008).
- **Images and rich text for the core:** `toImageRef` is the one place a media record becomes the kernel's own `ImageRef` (only the fields the site reads, the smaller copies that have a file, the caption as rich text), and `toRichTextValue` the one place a stored editor document becomes the kernel's opaque `RichTextValue`; every area's `data/` mappers and the rich-text blocks use them (`imageRef.ts`, `richTextValue.ts`, #1697).
- **Categories for the core:** `payloadCategoryStore` is the categorized trait's store (the kernel's `CategoryStore`, `src/platform/lib/categorized.ts`): the one place an area's reads of the shared categories reach their table, visitor reads of slug and title only; an area's adapter passes it its Payload (`categoryStore.ts`, #1778).
- **Title band photo:** `bandBackdropField` is the one `backdrop` group of posts and events (phone, tablet, desktop crops, pictures only) (`bandBackdrop.ts`, `src/platform/lib/bandBackdrop.ts`, #1024).
- **Libraries doing real work:** Payload and its plugins (SEO, redirects, nested docs, form builder, search, MCP), `@payloadcms/db-sqlite` over libsql.

## Behaviors and events

- **Jobs run inside the app's one process:** scheduled publishing every minute (`default` queue, at most 10 a run) and the retention queue; Payload starts them on the first request through its routes, never during build (`jobRunners.ts`, `retentionJobs.ts`, decisions 0010 and 0011; listed in the [jobs reference](../../../docs/reference/jobs.md)). A retention job left processing for over an hour is queued again before the next is scheduled; the scheduled-publish queue has no such recovery.
- **`expireCacheTag` drops a tag now,** as `revalidateTag(tag)` did before Next 16; hooks run outside actions, where `updateTag` is not available. A scheduled publish runs outside a request and cannot expire tags, so pages catch up within 10 minutes (`expireCacheTag.ts`, decision 0011).
- **Edit locks and job stats** are open to any signed-in user in Payload with no option to change it, so `restrictEditLocks` (staff) and `restrictJobStats` (admin) reset them after the config is built; editors may queue and cancel jobs, only admins run them (`restrictEditLocks.ts`, `restrictJobStats.ts`).
- **The seed is on in any non-production build** and off in production with no switch; its route answers 404 there and admins only elsewhere (`isSeedEnabled.ts`, `src/app/(frontend)/next/seed/route.ts`).
- **Media:** staff upload, anyone reads, only admin deletes; `alt` is required; credit, license, license link and an optional http(s) source link; `toLicenseName` builds the credit line; `imagesOnly` limits upload fields to pictures (`media.ts`, `src/platform/lib/mediaLicenses.ts`, `imagesOnly.ts`).
- **A write that meets a database lock waits up to `SQLITE_BUSY_TIMEOUT_MS` (5 s)** before failing; libsql waits synchronously, so the whole process pauses meanwhile. It holds only because the site runs no database transactions; the deploy's migration step retries once after a short wait (`sqliteBusyTimeout.ts`, #153, #1147, #1326; `ops/README.md`). WAL mode is off, a separate decision.

## Shared pieces it uses

- Payload's own types and plugins, the Nodemailer adapter and the site timezone; business areas meet each other only through `src/payload.config.ts` and the pages in `src/app/` (decision 0008).
- Business-area notes that rely on it: [Events](../../modules/events/README.md) and [News](../../modules/news/README.md) (review queue, drafts, paging), [AI agent access](../../modules/agents/README.md) (review queue, roles), [Accounts](../../modules/accounts/README.md) (roles), [UI kit](../ui/README.md) (`AdminBar` reads `isStaffRole`).

## Rules and the tests that protect them

- **Roles:** `admin`, `editor`, `guest`, `resident`, `agent`; only admin and editor are staff, guest and resident have the same access, and a user with no role counts as a guest (`getRole`), and a principal from another collection (an MCP key acting as itself) counts as signed out. `isNoOne` refuses every operation, admins included, and `serverOnlyFieldAccess` does the same for a field (`roles.ts`; `roles.test.ts`, `src/payload.config.roles.test.ts`, `src/payload.config.protectedFields.test.ts`).
- **Public lists never show drafts:** `PUBLISHED` filters on `_status` even for staff; `authenticatedOrPublished` lets staff read everything and others published only (`published.ts`, `authenticatedOrPublished.ts`; `accessPolicy.test.ts`).
- **A non-staff create is held:** REST, GraphQL, MCP or the Local API with a user stores a `suggested` draft that must name a source and an http(s) source link; any other write by them is refused; the one exception is a create with a ticket the agents' publish rule issued for that collection and source id (an object in a module-private set, spent after the create, so nothing sent can forge one), which is published and records its decision; server code with no user (the seed) passes; blank text becomes null so unique ids never collide on blanks (`reviewQueue.ts`, `publishTicket.ts`; `src/payload.config.reviewQueue.test.ts`, `src/payload.config.reviewQueueApi.test.ts`, `src/platform/lib/reviewQueue.test.ts`, `src/modules/agents/cms/tools/publishRuleInjection.payload.test.ts`).
- **A scheduled publish runs on time and queues are restricted** (`src/payload.config.scheduledPublishing.test.ts`, `jobRunners.test.ts`, `retentionJobs.test.ts`, `restrictJobStats.test.ts`, `restrictEditLocks.test.ts`).
- **Titles stop at one shared limit when publishing,** not when saving a draft (`src/payload.config.titleLimit.test.ts`, `contentCollection.test.ts`).
- **`testing/mcpRequest.ts` sends MCP calls to `/api/mcp`** with an API key, an OAuth access token or none, returns the status, headers and body, lists the tools a credential is offered, and creates a key with the scopes and expiry a test asks for (`src/modules/agents/use-cases/oauth/signIn.payload.test.ts`, `src/modules/agents/cms/scopes.keys.payload.test.ts`).
- **`testing/inMemoryPayload.ts` boots Payload on in-memory SQLite** for tests that send real requests; its one-paragraph rich text (`paragraph`) is built with the shared Lexical builders in `src/platform/lib/lexicalNodes.ts` (#1671).
- **A fact tab's label stops at one short limit** so it fits its button (`src/payload.config.factTabs.test.ts`, `testing/factTabsRequests.ts`).
- **Links, paging, cursors:** `resolveLink.test.ts`, `documentHref.test.ts`, `keyset.test.ts`, `src/platform/lib/cursor.test.ts`.
- **A migrated database keeps the schema's delete rules:** `src/payload.config.foreignKeyRules.test.ts` compares every foreign key with a schema-built database, built by `testing/migratedDatabase.ts` (the real migrations, for any test that must see production's shape; `insertRawRow` writes a row the way an older release left it, for a database behind the config, and `withLaterColumns` adds for a while every column the config has and an existing table lacks); `src/payload.config.deleteRules.test.ts` deletes media and locked documents on it; the migration's `up`, `down` and refusals are in `src/payload.config.deleteRulesMigration.test.ts` and `src/payload.config.deleteRulesGuards.test.ts`, on a database `testing/productionLikeData.ts` fills like production (#1559).
- **The busy timeout needs no transactions:** `src/payload.config.busyTimeout.test.ts` fails if transactions are turned on; the migration retry is `ops/migrate-retry.test.mjs`.

## Boundaries

- **May rely on:** Payload and its plugins, the generated types and the [Shared kernel](../lib/README.md); apart from one test helper (`testing/markdownConverters.ts`, which reads a rich-text type), it imports no other platform folder. The model is [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2; rules G8 and G9 in §2.1).
- **Must not rely on:** any business area or the app shell (lint enforces it, G3). Its intended callers are `data/`, `cms/`, other platform services and `payload.config.ts`; nothing enforces that yet (G10 and L10 in §2).
- **To remove** (planned, 0026 §3.1, items by number): use cases importing role checks and link rules from it, whose pure parts move to the kernel (11); the Site pages footer screen (15) and the Accounts menu (17) importing it; the design system's admin bar and live-preview listener, which move in (24); the app shell importing `documentHref`, `roles`, `isSeedEnabled` and `adminRoutes` (29); the link field's `pages` and `posts` references, an undeclared data link (21). Planned to arrive here: the stored shapes now in the kernel (3), the rich-text block schemas (26), and the storage adapter for tags (3.2; the categorized trait's is here, `categoryStore.ts`); the trait, the tags and the content base themselves belong to the Shared kernel (1.2, 1.7).

## Decisions

[0004](../../../docs/architecture/decisions/0004-email-through-smtp.md), [0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0010](../../../docs/architecture/decisions/0010-contact-data-retention.md), [0011](../../../docs/architecture/decisions/0011-scheduled-publishing-runner.md), [0014](../../../docs/architecture/decisions/0014-cursor-paging-for-load-more.md).

## Known gaps

- The link field's custom URL is not checked with `isLinkAddress`, and `resolveLink` passes it through as typed; only editorial links and chart sources are checked (`link.ts`, `resolveLink.ts`).
- `populatePublishedAt` reads the request body, not the document, and has no test of its own.
