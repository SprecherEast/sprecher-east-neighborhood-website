---
name: 'Directory'
type: module
summary: 'FAQ, resources, groups, portraits.'
aliases: ['FAQ', 'resources']
relationships: []
---

# Directory

The FAQ page and the neighborhood resources page, and the collections behind them (`faq`, `resources`),
plus a `team-members` collection no page reads yet. Fields, access and hooks:
[faq](../../../docs/reference/content-types/faq.md) (build it with `npm run docs:generate`),
[resources](../../../docs/reference/content-types/resources.md),
[team-members](../../../docs/reference/content-types/team-members.md); routes:
[screens](../../../docs/reference/routes.md).

## Screens

| Screen    | Route                | Data comes from                                                                                  |
| --------- | -------------------- | ------------------------------------------------------------------------------------------------ |
| FAQ       | `/faq`               | `faq` (`findFaqEntries`); title and intro are hardcoded in `src/app/(frontend)/faq/page.tsx`     |
| Resources | `/resources/<group>` | `resources` (`findResources`); title and intro are hardcoded in `.../resources/[group]/page.tsx` |

## How the pieces link

- A collection's category options are the lists the pages head their sections with, so stored values and headings can't drift: `FAQ_CATEGORIES` and `RESOURCE_CATEGORIES` (`domain/categories.ts`, used by `cms/faq.ts`, `cms/resources.ts`, `domain/sections.ts`).
- `order` sorts each list, lower first, default 99; both the collection's default sort and the store use it (`cms/orderField.ts`, `data/queries.ts`). Entries with the same `order` list newest first, as they always have; the store names that order rather than leaving it to Payload's fallback (#1862).
- `photo` shows only when `category` is `elected-officials`, the photo is loaded as an image and `photoCredit` is set. The card draws it with the resource's own credit and source, never the media item's (`domain/resourcePortrait.ts`, `cms/resources.ts`).
- FAQ answers load their linked pages and posts at depth 1 so links keep their address; a document the reader may not see stays an id and shows as plain text (`data/queries.ts`). A page or post save refreshes pages, but never `/faq` ([Site pages](../site/README.md), [News](../news/README.md)), so a renamed target shows there when `/faq` next re-renders, within 10 minutes.
- The pages read through the area's storage port, `DirectoryStore` (`domain/ports.ts`, #1862): `server.ts` binds the Payload store from `data/adapter.ts` and exports its two reads as `findFaqEntries` and `findResources`, with no use case between (decision 0016). The Payload store (`payloadDirectoryStore` in `data/queries.ts`) maps the stored documents to the area's own types (`domain/types.ts`): `data/mappers.ts` turns the stored id into the kernel's opaque `ItemId` (text, with `toItemId`, #1863), an FAQ answer into the kernel's opaque rich text and a resource's portrait into the kernel's own image, which is none until loaded (#1697); the other fields pass through. The pages use an id only as a list key.

## Behaviors and events

- Both pages list every published entry (up to 200), grouped by category in the list's order, keeping `order` within each group (the same `order` newest first); categories with no entries are left out. An entry with no category, or one no longer on the list, goes under General (FAQ) or Other (resources) (`domain/sections.ts`, `data/queries.ts`).
- Resources sit in five groups, each its own page at `/resources/<group>` (utilities, government, safety and health, housing and renting, community and family). `RESOURCE_GROUPS` holds the categories of each (every one in exactly one; Other and unlisted ones are in Community and family); a group with no resources still has its page, with a short "being added" message. A group with several categories names each under its heading. Each page ends with related links to the other groups, an unknown address is not found, and `/resources` redirects for good to the first group; the sitemap lists each group page (`src/app/sitemap.ts`, `domain/groups.ts`, `src/app/(frontend)/resources/[group]/page.tsx`, `redirects.js`, #1245).
- Any save or delete of an entry refreshes that collection's page (every group page for resources) and its cache tag, drafts included; the pages show only published entries. The collections' hooks only announce the change through the Content changed port (`FAQ_CONTENT`, `RESOURCE_CONTENT` in `domain/contentKind.ts`); the Next.js adapter at the app edge refreshes the pages (`src/app/nextContentChanged.ts`, #1765). The pages are static and re-render every 10 minutes anyway (`revalidate = 600` in each `page.tsx`).
- The seed fills a new database only, so correcting an address there changes nothing on the live site. A live resource is corrected in Admin, or by a reviewed data migration that matches its name and its known wrong link, so an editor's later change is kept (`src/migrations/20261229_060000_resource_links.ts`, #2207).
- Team members: stored with `order`, `status` and `photo`, but no page or query reads them (see Known gaps). Their email is readable by staff only, so the public API omits it (`cms/teamMembers.ts`, #140).
- `publishedAt` is filled in on save when the request leaves it empty (`populatePublishedAt` in `cms/faq.ts`, `cms/resources.ts`).

## Shared pieces it uses

- Collection helpers from `src/platform/payload/`: `draftContentAccess`, `populatePublishedAt`, `imagesOnly`, `published`, `contentChangeHooks`, `roles` (`cms/`, `data/queries.ts`).
- UI kit from [`src/platform/ui/`](../../platform/ui/README.md) (`Card`, `Disclosure`, `Media`, `ImageCredit`, `Link`, `Text`) and `RichText` from [`src/platform/richtext/`](../../platform/richtext/README.md) (FAQ answers and the `FAQPage` text).
- Where it meets other business areas (decision 0008): the pages in `src/app/(frontend)/faq` and `resources`, and `src/payload.config.ts` for the collections.

## Rules and the tests that protect them

- **Sections follow the category lists.** Entries group in the list's order, keep `order` within a group, and an entry with no category or an unlisted one goes under General (FAQ) or Other (resources); the option lists and the headings are one definition so they cannot drift (`domain/categories.ts`, `domain/sections.ts`; `domain/categories.test.ts`, `domain/sections.test.ts`).
- **Resources sit in five groups,** each its own page; every category is in exactly one group (Other and unlisted ones in Community and family); an empty group still has its page; an unknown group is not found (`domain/groups.ts`).
- **A portrait needs its own credit.** `photoCredit` is required once a photo is set and must leave out "Photo:", which the card adds. It shows only for elected officials, when the photo is an image and `photoCredit` is set; the card draws the resource's credit and source, never the media item's (`domain/resourcePortrait.ts`, `cms/resources.ts`; `domain/resourcePortrait.test.ts`, `data/queries.resources.test.ts`).
- **Links are web addresses.** `url`, up to three extra links (label and URL both required) and the photo source must start with `http://` or `https://`, and the card drops one that fails (`domain/resourceUrl.ts`, `ui/ResourceCard.tsx`; `domain/resourceUrl.test.ts`, `ui/ResourceCard.test.tsx`).
- **A note keeps portraits from reading as an endorsement** under the Elected Officials heading (`RESOURCE_SECTION_NOTES`, #393).
- **FAQ answer links keep their address,** or fall back to plain text when the reader may not see the target (`data/queries.ts`; `data/queries.faq.test.ts`). The page emits schema.org `FAQPage` data (`ui/faqJsonLd.ts`; `ui/faqJsonLd.test.ts`) and its rows open without JavaScript (`ui/FaqList.test.tsx`).
- **The store lists what a visitor may see, in a total order.** Published entries only, lowest `order` first, the same `order` newest first; each entry has an id of its own, as opaque text; a resource with no portrait has none, and a category comes back as stored. One contract suite holds the Payload store and the in-memory fake to it (`domain/ports.ts`; `testing/directoryStoreContract.ts`, run by `data/directoryStore.test.ts` and `testing/inMemoryDirectoryStore.test.ts`).
- **`order` is a sidebar number,** 99 by default, lower first (`cms/orderField.ts`; `cms/orderField.test.ts`).

## Boundaries

- Entry files: `index.ts` (types, category lists and section rules, safe for clients), `server.ts` (server-only reads and components), `cms.ts` (the three collections, never server-only).
- Layers: `domain/` (rules and the storage port), `data/` (the Payload store, reached only through `data/adapter.ts`), `cms/`, `ui/`, and `testing/` (the in-memory fake and the contract suite). There are no use cases: the reads have no logic of their own. It imports no other business area; lint enforces it (`eslint.boundaries.config.mjs`).
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Lint enforces all three, in every area ([0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2).
- **Held with no exceptions:** Directory is a ported area (`PORTED_AREAS` in `scripts/architecture/vocabulary.mjs`, #1863): the lint baseline may hold no entry for it, so a new break of an import rule fails lint, and `scripts/architecture/lint-ported.test.mjs` proves a raw `data/` import from `server.ts` fails. The storage port (#1862) and the area's own types with opaque ids (#1863) clear [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §3.1 item 6 for this area (item 5 was cleared by the kernel's own image and rich-text types, #1697); the scan finds nothing left to remove here.

## Decisions

[0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0016](../../../docs/architecture/decisions/0016-one-service-helper-no-pass-through-use-cases.md).

## Known gaps

- No page or query reads `team-members`; the public board page is #755. Only the collection, the seed and access tests use it.
- The store reads at most 200 entries of each list; fine for lists this small (`data/queries.ts`).
