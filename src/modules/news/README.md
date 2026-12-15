---
name: 'News'
type: module
summary: 'posts, bylines, search, categories, top issues.'
aliases: ['posts', 'categories']
relationships: []
---

# News

News posts and everything around them: the `posts` collection, the `categories` tree (configured here today; it belongs to the shared content base, record 1.7), the search index, the "top issues" block and the archive block's posts. Not events or the page builder. Fields, access and hooks: [posts](../../../docs/reference/content-types/posts.md) (build it with `npm run docs:generate`), [categories](../../../docs/reference/content-types/categories.md), [search](../../../docs/reference/content-types/search.md); routes (`/posts`, its numbered pages, `/posts/[slug]`, `/search`): [routes](../../../docs/reference/routes.md).

## Screens

Listing, post page, search page and the blocks' components are in the generated [routes](../../../docs/reference/routes.md) and [UI element coverage](../../../docs/reference/ui-coverage.md). The post page's breadcrumb is fixed text (Home, News & Updates, the title), not the category tree (`src/app/(frontend)/posts/[slug]/page.tsx`).

## How the pieces link

- **In the CMS:** `posts` (drafts, scheduled publish, review-queue fields, `backdrop`), the `categories` tree (configured here today; shared content base, record 1.7), the `search` index and the "top issues" and archive blocks. **Libraries doing real work:** Payload's search and nested-docs plugins; Lexical for the text ([Rich-text adapter](../../platform/richtext/README.md)).
- `authors` (users, private) becomes `populatedAuthors` (names only) on every read, copied past access control and left out when an author is missing (`cms/populateAuthors.ts`); the byline joins them "Ana, Ben and Cy" (`domain/authors.ts`).
- A card's summary is the post's search-engine description, its picture the share image, both from `meta` (`domain/types.ts`, `data/mappers.ts`).
- `sourceName` and `sourceUrl` become the card's plain-text source and the page's link. The link is kept only when absolute http(s); a link without a name is named by its host; with neither there is no source (`data/mappers.ts`, #483).
- A search entry copies the title (falling back from the search-engine title), slug, description, image, categories (with titles), the source, and an event's `cancelled` (`cms/searchFields.ts`, `cms/searchSync.ts`). The plugin indexes posts and events, chosen in `src/payload.config.ts`.
- Categories form a tree (the collection is configured in News's folder today; it belongs to the shared content base, record 1.7): the nested-docs plugin adds `parent` and `breadcrumbs` (`src/payload.config.ts`). Events use the same tree (`src/modules/events/cms/events.ts`). `defaultImage` is the image an agent's suggestion gets, from the nearest category up the parents (`cms/categories.ts`; rule in `src/modules/agents/domain/suggestion.ts`).

## Behaviors and events

- **The search page shows a list-shaped placeholder** while it is built (`src/app/(frontend)/search/loading.tsx`, the kit's `PagePlaceholder`), and the post sidebar's links go through `AppLink`, so a tap shows the page-move progress bar (`ui/SidebarPosts.tsx`, #1966).
- **A save refreshes the right pages:** saving a published post, unpublishing one or deleting one refreshes its page, `/posts`, the numbered pages, `/`, every CMS page and the posts sitemap tag; saving a draft refreshes nothing (#484). The collection's hooks only announce the change through the Content changed port (`POST_CONTENT` in `domain/contentKind.ts`, `cms/posts.ts`); the Next.js adapter at the app edge refreshes the pages (`src/app/nextContentChanged.ts`, #1765). Renaming a published post also refreshes the address visitors knew and redirects it to the post (site's `cms/rememberOldAddresses.ts`, #838). A refresh that fails is logged as a warning and the search index still follows the save: an edit updates the entry and a take-back removes it, for posts and events (`cms/searchAfterFailedRefresh.payload.test.ts`, #1670).
- **`publishedAt` is set to now** when a post is published without one (`cms/posts.ts`).
- **A post's suggestion binding** maps a suggested post onto `posts` for the kernel's suggestion contract: the card text and the link-preview text are both the search-engine description, the cover is `heroImage`, the link-preview picture is the search-engine image, and a new suggestion gets its category's picture as both. It is exported from `cms.ts` as `postSuggestions` over the Payload adapter kit's store; nothing calls it yet (`cms/suggestions.ts`, `domain/ports.ts`, `cms/suggestions.payload.test.ts`, #1871).
- **Posts created by agents or non-staff are `suggested` drafts**: the one exception is a create carrying a server-made ticket that allows a publish (#1502, decision 0024), which filing never asks for (`submitSuggestion` always files a draft, #2040, decision 0029); agents never update a post (`holdSuggestions` in `cms/posts.ts`, `suggestibleContentAccess`).
- **The archive block** (home page "Recent News") lists the newest posts (the editor's field starts at 10; an empty or zero limit gives 3, `DEFAULT_LIMIT` in `application/findArchivePosts.ts`), optionally in some categories, or the posts the editor picked, leaving out those the reader may not see (`application/findArchivePosts.ts`).
- **The post page** has a plain title band and category, an author-and-date metadata bar, and the post's `heroImage` whole as the first thing in the article column (a post with no picture shows none and no gap); it emits schema.org `Article`, naming the original source with `isBasedOn` (`ui/postHeader.tsx`, `ui/postJsonLd.ts`, #1002, #1013, #1055). A post can carry a title band photo, `backdrop` (phone, tablet and desktop crops), separate from `heroImage` and the share image (`cms/posts.ts`, `src/platform/payload/bandBackdrop.ts`, #1024).
- **Search matches** title, slug and search-engine title or description; spaces around a query do not matter and an empty query lists every entry, at most 12; the box follows typing after a 200 ms pause (`data/filters.ts`, `domain/search.ts`, `ui/SearchBox.client.tsx`, `ui/searchHref.ts`).
- **GraphQL and nested-docs stay on** but nothing on the site reads `breadcrumbs` or makes a GraphQL call; GraphQL is open to any collection under its own access rules and only the account verify mutation is refused. What it is for is undecided (`src/payload.config.ts`).

## Shared pieces it uses

- Collection helpers from `src/platform/payload/`: `contentCollection`, `draftContentAccess`, `reviewQueue`, `seoTab`, `keyset`, `published`, `resolveLink`, `contentChangeHooks`; the Content changed port and the content addresses (`documentHref`) from the kernel (`src/platform/lib/contentChanged.ts`, `src/platform/lib/documentHref.ts`).
- UI kit from `src/platform/ui/` (`Card`, `LoadMore.client`, `Field`, `Section`, `Text`, `DateTime`).
- Where it meets other business areas (decision 0008): `src/payload.config.ts` (search and nested-docs setup, which names events), the block registry in `src/app/(frontend)/[slug]/pageBlocks.tsx` (archive and "top issues"), and the posts page, which joins the events sidebar.
- Related notes: [Events](../events/README.md) (shares `categories` and the search index, and supplies the sidebar), [AI agent access](../agents/README.md) (suggest posts and use a category's `defaultImage`), [Site pages](../site/README.md) (draw the archive and "top issues" blocks), [Rich-text adapter](../../platform/richtext/README.md) (a post's content, blocks and width rule), [Payload adapter kit](../../platform/payload/README.md) (review queue, keyset paging).

## Rules and the tests that protect them

- **The listing is published posts, newest first, 12 a page.** Numbered pages serve visitors without JavaScript; "Load more" asks for what follows the last post by cursor, so a removed post skips nothing, and its action refuses an invalid cursor (`data/queries.ts`, `actions.ts`, decision 0014; `data/queries.keyset.test.ts`, `data/filters.test.ts`, `actions.test.ts`).
- **An author's account stays private:** `authors` becomes `populatedAuthors` (names only) on every read, copied past access control and left out when an author is missing; the byline joins them "Ana, Ben and Cy" (`cms/populateAuthors.ts`, `domain/authors.ts`; `domain/authors.test.ts`).
- **A card's source is plain:** `sourceName` and `sourceUrl` become a text source and the page's link; the link is kept only when absolute http(s), a link without a name is named by its host, and with neither there is no source (`data/mappers.ts`, #483; `data/mappers.source.test.ts`, `data/queries.source.test.ts`).
- **A search entry copies** the title (falling back from the search-engine title), slug, description, image, categories with titles, the source and an event's `cancelled`; an entry without a slug is dropped from results (`cms/searchFields.ts`, `cms/searchSync.ts`, `data/mappers.ts`; `cms/searchSync.test.ts`, `data/mappers.test.ts`).
- **"You may also like" never lists the post itself:** `relatedPosts` cannot name it and the block leaves out the post and its related posts (`cms/posts.ts`, `domain/related.ts`; `domain/related.test.ts`).
- **"Top issues" shows one to five items,** title up to 80 and summary up to 200 characters, most important first with the day it was last reviewed; an item with no title, or whose link the visitor cannot read or is unsafe (not http(s) or a path on this site), is left out, and with none left nothing is drawn (`domain/topIssues.ts`, `data/mappers.ts`, `ui/TopIssuesBlock.tsx`; `data/mappers.topIssues.test.ts`, `ui/TopIssuesBlock.test.tsx`).
- **Categories form one tree shared by events and news:** the nested-docs plugin adds `parent` and `breadcrumbs`; `defaultImage` is the image an agent's suggestion gets, from the nearest category up the parents (`cms/categories.ts`, `src/modules/agents/domain/suggestion.ts`).
- **Text keeps the reading width** unless the post holds a row-of-cards block (the four listed in the [Rich-text adapter](../../platform/richtext/README.md)) (`articleColumnClass` in `src/platform/richtext/articleColumn.ts`, #774). A save announces the right change (`cms/posts.test.ts`), and the refresh names only routes that exist (`src/app/nextContentChanged.test.ts`); suggestions are held (`src/payload.config.reviewQueue.test.ts`); posts sit on the shared categories (`src/payload.config.sharedCategoriesMigration.test.ts`); cards, sidebar and header, and the addresses they link to: `ui/PostCard.test.tsx`, `ui/SidebarPosts.test.tsx`, `ui/postHeader.test.tsx`, `ui/SearchBox.client.test.tsx`, `ui/postJsonLd.test.ts`, `ui/postHref.test.ts`, `ui/searchHref.test.ts`.

## Boundaries

- Entry files: `index.ts` (types and pure rules, safe for the proxy and clients), `server.ts` (use cases and components), `cms.ts` (collections, block, search options).
- **The core holds no stored id or page address** (decision 0026 §3.2, as Events did, #1826, #1827; #1875): every id (a post's, a category's, a search entry's) is the kernel's opaque `ItemId`, which the mappers make with the adapter kit's `toItemId` and the queries and `data/filters.ts` read back with `toStoredIds`, an id that names no stored item leaving out nothing, and a category filter left with none listing nothing (`MATCHES_NO_ROW`), all three from `storedId.ts`. A summary says what it is (`kind`, a post or an event in search results), and `ui/` makes the addresses: a card's, the sidebar's and the structured data's in `ui/postHref.ts` (over the kernel's `documentHref`), the search page's in `ui/searchHref.ts`; `server.ts` adds the post page's own for its metadata.
- Layers: `domain/`, `application/`, `data/`, `cms/`, `ui/`. It imports no other business area; naming another business area's collection (`users`) is on the to-remove line below, and the scanner rule for it is new, not enforced yet (§2.3, rules D2 and D3, checked by the map scanner and not by lint, §2.4).
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Which of these lint enforces today is marked in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2 (E enforced, B enforced with a baseline, P partly, N new); the rest is planned.
- **To remove** (planned, [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §3.1, items by number): Kernel content types in domain files (item 5); Next.js draft mode (8) and React `cache` (9) in `getPostBySlug`; use cases reaching their own `data/` (12) and entry files reaching raw `data/` (14); Payload request code in 2 hooks (18); the `categories` and `users` relation fields (21) and `populateAuthors` reading `users` (22); AI agent access writing suggestions straight into `posts` (23), planned to be replaced by a suggestion-intake contract News publishes.

## Decisions

[0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0013](../../../docs/architecture/decisions/0013-cms-content-through-mappers.md), [0014](../../../docs/architecture/decisions/0014-cursor-paging-for-load-more.md).

## Known gaps

- Search shows only the first 12 matches, with no paging or count (`data/queries.ts`): #841.
- The posts sitemap lists at most 1000 posts (`listPostSlugs` in `data/queries.ts`): #842.
