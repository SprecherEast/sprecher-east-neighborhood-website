---
name: 'App shell'
type: feature
summary: 'layout, sitemap, proxy (bounded paging), headers, Payload config.'
aliases: ['app shell', 'composition root', 'payload config', 'proxy']
relationships: []
---

# App shell

The files that put the business areas together. The root layout, home page, error and not-found pages and the version and preview routes under `src/app/(frontend)/`; `sitemap.ts`, `robots.ts` and `global-error.tsx` under `src/app/`; the proxy (`src/proxy.ts`); and the Payload config (`src/payload.config.ts`), where every collection, global, plugin and job is listed. Business areas never import each other, so this is the one place they meet (decision 0008). Each page's own note is its business area's; the list of screens is the [screens reference](../../docs/reference/routes.md) (build it with `npm run docs:generate`), the addresses the [endpoints reference](../../docs/reference/endpoints.md).

## How the pieces link

- **The config** lists the collections of [Events](../modules/events/README.md), [News](../modules/news/README.md), [Directory](../modules/directory/README.md), [Accounts](../modules/accounts/README.md), [Email verification](../modules/verification/README.md), [AI agent access](../modules/agents/README.md) (its runs, review items and review log, #2043), [Site pages](../modules/site/README.md) and `media`, the globals (header and footer from Site pages, the publish rule's settings from AI agent access), the plugins (SEO, redirects, nested docs, search, form builder, MCP, whose options it builds with News's and Events's suggestion contracts so AI agent access never writes their tables, #1872, and AI agent access's `mcpAnswersWhenDone`, run after the MCP plugin so a call answers once its tool has finished, #1853), the SQLite adapter, the email adapter, the jobs and their access (the hourly retention tasks of Contact forms, Email verification, Accounts and the AI agent access run log, #1698, and AI agent access's publisher, built with News's and Events's suggestion contracts, #1976), and the GraphQL rule that refuses the account verify mutation (`src/payload.config.ts`). It then restricts edit locks and job stats ([Payload adapter kit](../platform/payload/README.md)).
- **`(frontend)/redirects.tsx` joins News' and Events' address lookups to Site pages' redirect follower** (decision 0008, #1919): the `[slug]`, `posts/[slug]` and `events/[slug]` pages mount it, so a redirect to a post or an event is answered by the area that owns it.
- **The layout** joins the header and footer, the account slots, the theme (`InitTheme`, `TabLinkScript` for the tab a link names, `Providers`, `ThemeDecoration`), the visit counter, `VersionCheck` and the page-move progress bar (`NavigationProgress`, which marks `<main id="main-content">` busy while it shows, #1966) ([Theme](../platform/theme/README.md), [Platform services](../platform/service/README.md), [UI kit](../platform/ui/README.md)); the page-builder's block registry is `[slug]/pageBlocks.tsx` ([Site pages](../modules/site/README.md)).
- **Saves refresh pages through the Content changed port** (decision 0026 §3.2, #1765): the config joins the Next.js adapter (`nextContentChanged.ts`) with Site's listener that remembers a renamed item's old address (#838), and passes them to the events, posts, pages, FAQ and resources collections, whose hooks only announce what changed. The adapter is the one place that knows which addresses, route patterns (with their route groups) and cache tags show each kind of content; it takes `documentHref` (the kernel's, #1860) and `expireCacheTag` from the config, so it imports no adapter kit. A renamed item's old address is refreshed too. Every refresh is tried even when one fails, and the failures are thrown together afterwards, for the hook to log (#1670). A saved or deleted resource refreshes every group page (`/(frontend)/resources/[group]`, #1792); a saved post also refreshes Past news and its numbered pages (#1817). Its test pins each kind's refreshes and checks each route pattern names a real page (`nextContentChanged.test.ts`).
- **Placeholders while a page is built:** search, log in, sign up, forgot password and account each have a `loading.tsx` that draws the kit's `PagePlaceholder`, so a tap shows the page's shape at once ([Notices](../platform/ui/notices/README.md), #1966).
- **The sitemap** reads each business area's slug list under its own cache tag, lists the fixed list pages, lists Past news ahead of the posts only while it holds a post (#1817), and leaves out account pages (`sitemap.ts`).
- **Response headers** come from `next.config.js`: the `/api/` ones are in the [Payload routes](<(payload)/README.md>), the pages that refuse framing in [Accounts](../modules/accounts/README.md).
- **Libraries doing real work:** Next.js (routing, caching, metadata) and Payload.

## Behaviors and events

- **The proxy runs before any page and answers 404 for a malformed paging address** (`/posts/page/zz`, `/past-news/page/zz`, `/events/list/x/1`, a category slug with the wrong shape), because Next would otherwise cache the 404 and a flood of junk URLs could grow the page cache without limit (#119); `/events?category=<slug>` redirects to the category's own page; the admin's Forgot and Verify pages redirect to the site's (`src/proxy.ts`).
- **The sitemap is rendered on request** and each list stays in the data cache until a save expires its tag, or 10 minutes, since a scheduled publish runs outside a request and cannot expire tags (`sitemap.ts`, decision 0011, #141).
- **`next build` skips the type check** (`typescript.ignoreBuildErrors` in `next.config.js`; CI's `tsc --noEmit` does it), so a green build proves nothing about types; stated in [project gotchas](../../docs/project/gotchas-site.md).
- **The home page re-renders every 10 minutes** (`page.tsx`); a failure of the layout itself shows `global-error.tsx`, which brings its own `<html>` and shows no error text (#521).
- **The OAuth discovery documents answer under `/.well-known/`** through `rewrites` in `next.config.js` (the routes live under `/oauth/discovery/`, owned by [AI agent access](../modules/agents/README.md)), and the config lists the OAuth clients and tokens collections (`next.config.js`; `src/app/wellKnownRewrites.test.ts`). Only the protected-resource document's path for the MCP address is served (RFC 9728 ties a document to the resource whose path it carries). The two connection pages, `/oauth/authorize` (reads no session) and `/oauth/approve`, and `/oauth/token` are AI agent access's too (`src/app/(frontend)/oauth/`).
- **The developer pages are not part of this app** (#1530): `dev.sprechereast.com` serves the static export of the separate project in `developer/` (its own `next.config.mjs`, `output: 'export'`, built by `npm run developer:build` from the UI kit, theme and fonts), so this app holds no route for them (nothing on `sprechereast.com` serves them; a preview carries a built copy of them as static files under `/developer-preview/` when its change touches them, #1463); they cannot read Payload; how they are built and published is in [`ops/developer-site.md`](../../ops/developer-site.md).
- **The developer pages share one shell** (`developer/app/layout.tsx`, `developer/app/shell/`, #1531): a header with the site's logo and bar, links to the home page, the showcase and the system map, and a light and dark switch that starts from the device setting and is kept on the device for every page; below `lg` a menu button opens a slide-out menu with those links and the showcase's side navigation. The home page has a panel for each page in `shell/pages.ts`.
- **The showcase page** (`developer/app/showcase/`, #1533) has a panel for every shared component, read from the generated index; how a panel, its preview and its use list work is in the [showcase note](../platform/ui/showcase/README.md).
- **`/api/version`** answers the build's id for `VersionCheck`; `/api/status/backup` answers the off-site backup's public health summary, the state and when it was checked or `unknown`, which the hourly watch reads ([the alert](../../ops/offsite-backup.md#the-alert), #1577; `api/status/backup/*.test.ts`); `/next/preview` and `/next/exit-preview` start and end draft mode for the admin's preview (`preview` needs `PREVIEW_SECRET`); `/next/seed` runs the demo seed for an admin where it is on ([Seed and preview accounts](../endpoints/seed/README.md)).

## Shared pieces it uses

- Every business area's public entries, `src/platform/` (theme, UI kit, SEO, payload helpers), and `getServerSideURL()` for the site address.

## Rules and the tests that protect them

- **Paging addresses are a bounded set:** page 1 to the maximum, two event scopes, a category slug with a valid shape (`src/proxy.ts`, `src/platform/lib/paging.ts`; `src/proxy.test.ts`).
- **The config wires every business area once and no one can skip a rule:** roles, protected fields, row counts, review queue and scheduled publishing are each tested against the real config (`src/payload.config.test.ts`, `src/payload.config.roles.test.ts`, `src/payload.config.protectedFields.test.ts`, `src/payload.config.scheduledPublishing.test.ts`, `src/payload.config.rowCounts.test.ts`).
- **Account pages stay out of the sitemap and search results** (`sitemap.test.ts`, `src/app/(frontend)/notIndexed.test.ts`); the layout's metadata and counter: `src/app/(frontend)/layout.test.tsx`, `src/app/nextConfigEnv.test.ts`; the developer pages stay out of this app and out of its sitemap: `developer/isolation.test.ts`; error pages: `src/app/global-error.test.tsx`, `src/app/(frontend)/error.test.tsx`; icons and critical hints: `src/app/icons.test.ts`, `src/app/criticalHint.test.ts`.

## Boundaries

- **May rely on:** every business area through its entry files, the [Shared kernel](../platform/lib/README.md), the [UI kit](../platform/ui/README.md) and the Theme, and [Platform services](../platform/service/README.md). Payload only in `payload.config.ts` and in the seed route, the one exception lint allows; the preview route asks Accounts who is signed in (`getCurrentUser`) and lets only a role the kernel's permission rules allow to edit content turn on draft mode (#1859). The model is [0026](../../docs/architecture/decisions/0026-architecture-model.md) (§1.2; rules G2 and G5 in §2.1).
- **Must not rely on:** an area's inner folders (G2) or any other Payload code (G5), both enforced by lint (`eslint.boundaries.config.mjs`); nor the [Payload adapter kit](../platform/payload/README.md) outside its `site/` folder (G10, enforced by lint).
- **To remove:** nothing is left of item 29 (0026 §3.1): the sitemap and the page for any address take `documentHref` and `HOME_PAGE_SLUG` from the kernel (#1860), the preview route asks Accounts (#1859, which also clears 28), and the proxy and the seed route read `adminRoutes` and `isSeedEnabled` from the kernel and no longer import the adapter kit (#1861); the seed route asks Accounts who is asking and decides with `roleMay(role, 'administer')`. It still runs Payload, the one route the rules allow to (G5), only to give Payload's own user to the seed's transaction.

## Decisions

[0008](../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0011](../../docs/architecture/decisions/0011-scheduled-publishing-runner.md); issues #115, #119, #521.

## Known gaps

- `src/environment.d.ts` types the environment variables by hand; the full list of variables is in [environment variables](../../docs/project/environment.md).
