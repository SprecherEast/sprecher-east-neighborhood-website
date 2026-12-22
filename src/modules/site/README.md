---
name: 'Site pages'
type: module
summary: 'CMS pages, blocks, layout (header: Site navigation).'
aliases: ['pages', 'page builder', 'hero']
relationships: []
---

# Site pages

How CMS pages are drawn: the hero, each page-builder block, and what a save refreshes. In the CMS: the `pages` collection (drafts, scheduled publish, a `backdrop` photo and an optional hero) and its blocks; the `header`, `footer` and redirects have their own note, [navigation](navigation/README.md). Not in the CMS: the block drawing, the hero geometry and the choice of which business area's block fills a slot. Fields, access and hooks: [pages content type](../../../docs/reference/content-types/pages.md) (build it with `npm run docs:generate`); the routes `/` and `/[slug]`: [screens](../../../docs/reference/routes.md); the kit pieces: [sections](../../../docs/reference/components/sections.md).

## Screens

| Screen        | Route          | Data comes from                                                                        |
| ------------- | -------------- | -------------------------------------------------------------------------------------- |
| Home and page | `/`, `/[slug]` | `getPageBySlug` (`home` is served at `/`); before a `home` page exists, a starter hero |

## How the pieces link

- **Blocks:** the pages collection holds the site's own blocks (content, call to action, section, map, archive) and takes other business areas' (form from [Contact forms](../contact/README.md), "this week" from [Events](../events/README.md), "top issues" and the archive's posts from [News](../news/README.md)) from `src/payload.config.ts`; `src/app/(frontend)/[slug]/pageBlocks.tsx` draws those (the form block after Contact forms' `toContactFormBlock` maps it to Contact's own form type), so Site pages imports no business area (0008; `cms/pages.ts`, `ui/RenderBlocks.tsx`).
- **The page store:** pages are read through Site pages' storage port (`domain/ports.ts`): `PageStore` gives the page a visitor may see at a slug and lists every such page, and `PagePreviewStore` gives the editor's preview, the latest edit with drafts. No Payload word crosses it, and drafts never leave the visitor's store. The Payload adapter is `data/pages.ts` (a visitor's query and a preview query), reached only through `data/adapter.ts`, which `server.ts` binds; an in-memory fake (`testing/inMemoryPageStore.ts`) passes the same contract (`testing/pageStoreContract.ts`, run by `data/pageStore.test.ts` and `testing/inMemoryPageStore.test.ts`). A plain read, so `server.ts` exports the bound store methods with no use case between (0016). The same port's `NavigationStore` gives the header's and footer's links (the [Site navigation](navigation/README.md) note).
- **The page's own type:** `getPageBySlug` gives a `PageDetail` (`domain/page.ts`): the slug, title, hero, layout, backdrop and search-engine fields, and no other stored field. Its layout's blocks are the site's own as plain props, plus other business areas' blocks and the archive block's post query as type parameters the core carries as stored and never reads; `toPageDetail` in `data/mappers.ts` fixes them to the stored types (0013, 0026 §3.1 item 10). The starter home page builds the same shape.
- **Mappers:** the site's own blocks reach `ui/` as plain props, other business areas' as stored (0013, `data/mappers.ts`). A block type the mapper does not know is dropped, and a new stored type without a case fails `tsc`; `RenderBlocks` draws a section itself and every other block with the registry's component for its `blockType`, so a type with no component draws nothing, and a block type the registry lacks fails `tsc` in `pageBlocks.tsx` (`PageBlockComponents`, fixed to the page's blocks in `server.ts`).
- **The archive block** stores `populateBy`, `categories`, `limit` and `selectedDocs`; the mapper passes them as `postQuery` and News loads the posts (`src/modules/news/application/findArchivePosts.ts`).
- **Libraries doing real work:** Payload's own pages collection with its SEO and redirects plugins (see the [Payload adapter kit](../../platform/payload/README.md)); the rich text is Lexical, in the [Rich-text adapter](../../platform/richtext/README.md).
- **Other notes:** [Directory](../directory/README.md) (a page save never refreshes `/faq`, so a renamed page shows there within 10 minutes), [UI kit](../../platform/ui/README.md).

## Behaviors and events

- **A save refreshes** a published page's path, `/`, every CMS page and the pages sitemap tag; unpublishing or deleting refreshes the same set; a save with `disableRevalidate` (the seed) refreshes nothing. The collection's hooks only announce the change through the Content changed port (`PAGE_CONTENT` in `domain/contentKind.ts`, `cms/pages.ts`); the Next.js adapter at the app edge refreshes the pages (`src/app/nextContentChanged.ts`, #1765). Events and News saves refresh every CMS page too.
- **Visitors get the published version;** editors in draft mode get the latest draft with access rules skipped: `server.ts` picks the preview store in draft mode, and the visitor's store otherwise. The page is read once per request (the per-request memo, `oncePerRequest`), so the page and its metadata share a query (`server.ts`, `data/pages.ts`; `testing/composition.test.ts`).
- **The page re-renders every 10 minutes** (`revalidate = 600`, 0011), so a scheduled publish shows within 10 minutes; `generateStaticParams` and the sitemap skip unpublished pages (`listPageSlugs`, the visitor's store's `listSlugs`, in `data/pages.ts`).
- **`publishedAt` is filled with now** when the save has none (`src/platform/payload/populatePublishedAt.ts`).
- **A page's `backdrop` photo** is drawn faded behind its hero and blocks (`toPageDetail` in `data/mappers.ts`, `src/platform/ui/PageBackdrop.tsx`, #777).
- **Map blocks** draw a picture made by `scripts/map-preview/`; a tap on the picture (mouse and touch only), or on the expand icon over its top-right corner (#1426) or the text button (the keyboard's two stops), opens the live map in a dialog (`ui/MapBlock.tsx`, `src/platform/ui/MapEmbed.client.tsx`, #764, #1419).

## Shared pieces it uses

- Collection helpers from `src/platform/payload/`: `draftVersions`, `previewAdmin`, `titleField`, `draftContentAccess`, `seoTab`, `imagesOnly`, `link`, `headingsEditor`, `contentChangeHooks`; the Content changed port from the kernel (`src/platform/lib/contentChanged.ts`).
- Kit and rich text: `Section`, `Card`, `CardGrid`, `Button`, `LinkButton`, `Media`, `Text`, `MapEmbed`, `GlassPanel`, `PageBackdrop`, `RichText`, `splitHeadingFromBody`.
- Where it meets other business areas (0008): `src/payload.config.ts` and `pageBlocks.tsx`.

## Rules and the tests that protect them

- **The hero's look comes from its type:** `highImpact`, `mediumImpact` and `lowImpact` become high, medium and low; `none` draws nothing. A hero draws nothing without text, image or links; a low hero needs text and never draws links or an image. Only the high hero splits its rich text (first heading is the page's `h1`, the rest the description on a `GlassPanel`); its photo crops around the upload's focal point and its title and description are placed from the horizon that point marks, which is the middle when no point is set; the high and medium heroes' photo is the first screen's picture, so it loads at once at high fetch priority (`Media`'s `firstScreen`, #2036), and `heroHasPhoto` tells the page to let its backdrop load lazily then, so a page has one early picture (`data/mappers.ts`, `domain/hero.ts`, `domain/hero.test.ts`, `app/(frontend)/[slug]/page.test.tsx`, `ui/heroGeometry.ts`, `ui/PageHero.tsx`; `data/mappers.pageHero.test.ts`, `ui/PageHero.test.tsx`, `ui/heroGeometry.test.ts`).
- **Hero and call-to-action links are ranked by position:** the first is the main action, the rest secondary, whatever look the editor picked; the medium hero keeps the editor's look (`ui/CallToActionBlock.tsx`; `ui/CallToActionBlock.test.tsx`).
- **A content block's layout comes from its columns' sizes,** not a field: one column, or only `full` ones, is single; four columns with none `full`, stats; two that are not both `half`, columns; anything else, cards. In cards a heading-only column without a link starts a card group and becomes its title (`toContentLayout` in `data/mappers.ts`, `domain/blocks.ts`; `data/mappers.test.ts`, `ui/ContentBlock.test.tsx`).
- **In a `cards` block, halves sit two to a row, a full card takes its own row and any other mix sits in thirds;** `cards` and `stats` sit on a surface band, the other layouts on the plain page (`ui/ContentBlock.tsx`; `ui/ContentBlock.test.tsx`).
- **A column's link button sits at the start, at the end or beside the text** (`linkAlign`: `start`, `end`, `beside`; beside floats it right under the opening heading with the text wrapping around it, and on a phone it falls under the text) (`cms/contentBlock.ts`, `ui/ContentBlock.tsx`, #961; `cms/contentBlock.test.ts`).
- **A share bar draws only when its four percents are all set and add up to 100** (`shareBar` in `data/mappers.ts`, `ui/ContentBlock.tsx`, #1266).
- **A section is a 12-column row** whose items have their own width, alignment, vertical position and phone order, all set in Admin (the options are the selects in `cms/sectionBlock.ts`, typed in `domain/blocks.ts`); reading and tab order follow the listed order from `lg` up (`cms/sectionBlock.ts`, `ui/SectionBlock.tsx`, `ui/columnSpan.ts`, #884).
- **Only a Google map embed address is stored or drawn:** a pasted iframe is cut to its `src`, and the address is checked again when mapped and drawn (`cms/mapBlock.ts`, `src/platform/lib/googleMapsEmbed.ts`; `cms/mapBlock.test.ts`, `data/mapBlockMapper.test.ts`, `ui/MapBlock.test.tsx`).
- **A save or delete announces the right change** (`cms/pages.test.ts`), and the adapter refreshes the right routes and tags (`src/app/nextContentChanged.test.ts`); blocks draw in order and unknown types are skipped (`ui/RenderBlocks.test.tsx`); the backdrop and the link-preview picture are images or none, and no stored field outside `PageDetail` crosses (`data/mappers.pageDetail.test.ts`).

## Boundaries

- Entry files: `index.ts` (types and pure rules, such as `heroHasPhoto`), `server.ts` (use cases and components pages render), `cms.ts` (collection and blocks, never server-only). Layers: `domain/`, `application/`, `data/`, `cms/`, `ui/`; no other business area is imported (`eslint.boundaries.config.mjs`).
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Which of these lint enforces today is marked in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2 (E enforced, B enforced with a baseline, P partly, N new); the rest is planned.
- **Links to other areas' content are declared by their owners** (decision 0026 rule D2, #1879): News lists the links Site pages' content types hold to `posts` (the redirect's target, the header's and footer's navigation, a page's hero, content, call-to-action, section and "top issues" links, the archive block's `selectedDocs`) and Events the redirect's link to `events`, and Contact forms the form block's `form` (to `forms`, #1918), each in its own `cms/dataLinks.ts`.
- **Done** ([0026](../../../docs/architecture/decisions/0026-architecture-model.md) §3.1, items by number): 8, 9, 10, 12, 14, 15, 19, 21 and 22, step by step from #1912 to #1919 (epic #1911); each step's entry is in [the record's Site pages file](../../../docs/architecture/decisions/0026-areas/site.md). Item 5 was cleared by the kernel's own image and rich-text types (#1697). Other areas' blocks and the archive block's post query cross the page store as values the core carries and never reads; the cached reads are bound in `server.ts`, never in `data/`; and the one read that needs other areas, a redirect to a post or an event, is joined in the app shell (`src/app/(frontend)/redirects.tsx`). The ports are in `domain/ports.ts` (`PageStore` and `PagePreviewStore`, `NavigationStore`, `RedirectStore` and `ItemAddresses`), each with an in-memory fake and one contract suite run on the fake and on Payload (`testing/pageStoreContract.ts`, `testing/navigationStoreContract.ts`, `testing/redirectStoreContract.ts`). The scan finds no break left in this area, and it is a ported area (`PORTED_AREAS` in `scripts/architecture/vocabulary.mjs`, #1920): the lint baseline may hold no entry for it, so a new break of an import rule fails lint, and `scripts/architecture/lint-ported.test.mjs` proves that a use case importing `data/` or Next.js's cache, an entry file importing a raw `data/` file, and a screen importing `data/` or the Payload adapter kit each fail.

## Decisions

[0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0011](../../../docs/architecture/decisions/0011-scheduled-publishing-runner.md), [0013](../../../docs/architecture/decisions/0013-cms-content-through-mappers.md).

## Known gaps

- The archive's `limit` starts at 10 in the editor (`cms/archiveBlock.ts`), but News uses 3 when it is empty or zero (`DEFAULT_LIMIT` in `findArchivePosts.ts`).
- `domain/hero.ts` says the title is the first heading for every look; only the high hero splits it.
