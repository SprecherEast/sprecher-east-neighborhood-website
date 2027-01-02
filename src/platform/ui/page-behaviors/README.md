---
name: 'Page behaviors'
type: feature
summary: 'version check, page-move progress bar, load more, live preview.'
aliases: ['version check', 'progress bar', 'loading bar', 'load more']
relationships: []
---

# Page behaviors

The kit parts that act on the page as a whole. Props, variants and where each is used: [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `AppLink` ([actions](../actions/README.md)) renders every route link as a `RouteLink`, which reports its move two ways (below); they and later the moves started from code (#1967) report to one store (`navigationPending.client.ts`), which `NavigationProgress` reads. The pages built on each visit show a `PagePlaceholder` ([toast, alerts and progress](../notices/README.md)) while the bar runs.
- `VersionCheck` shows its prompt as a `Toast` ([toast, alerts and progress](../notices/README.md)).
- The admin bar and the live-preview listener (see below) are not kit parts: each wraps a Payload package, so they live in the [Payload adapter kit](../../payload/README.md)'s `site/` folder (#1865, #1866).

## Behaviors and events

- **`VersionCheck`** (root layout) polls `/api/version` every 30 s while the reader is active and the tab visible; a different build shows a toast with Refresh that stays until closed; a dismissed build is not offered again; nothing happens when the server reports `development` (`VersionCheck.client.tsx`, `src/app/(frontend)/api/version/route.ts`, #1378).
- **`NavigationProgress`** (root layout, #1966) is a 4 px bar along the top of the screen, above the sticky header: a faint full-width track and a strong fill, both `primary-strong` (the primary color that passes on the page's surfaces in every theme), while a page move is on its way: it shows only after 150 ms (`NAVIGATION_PROGRESS_DELAY_MS`), so a quick move shows nothing; the fill starts at a fifth of the width and creeps toward the end ever slower (`nav-progress-grow`), then fills and fades when the page arrives. For a reader who asked for less motion it is still and full width. It is hidden from screen readers; while it shows, `<main>` carries `aria-busy`, and Next.js announces the new page. It also covers the slowest wait: a tab left open across a site update reloads the whole page on its next tap, and the bar stays until the browser leaves. When the browser restores a page from its back and forward cache, a move left over is forgotten (`NavigationProgress.client.tsx`).
- **`RouteLink`** is `next/link` with two signals, because neither covers every link. `LinkPending` inside it reports Next.js's `useLinkStatus` while the link is on screen; it draws nothing, and a link whose page is already prefetched never reports a wait (`LinkPending.client.tsx`). The tap itself (`onNavigate`) starts a move that ends when the address changes, which Next.js does once the new page is ready: this covers a link that leaves the screen as it is tapped, like the phone menu, which closes before Next.js marks the link. A tap on a link to the page already open (the logo on Home, the open page's own menu item) starts no such move, since the address won't change. `NavigationProgress` checks the address every 50 ms while a move is on its way, and such a move ends after 10 s at most (`FOLLOW_LIMIT_MS`) if the address never changes (`RouteLink.client.tsx`, `navigationPending.client.ts`).
- **`LivePreviewListener`** refreshes the page when the editor saves in Live Preview (it wraps a Payload package, so it lives in the [Payload adapter kit](../../payload/README.md)'s `site/` folder, not the kit), mounted only in draft mode: the post and event pages pass it to `ArticlePage` through its `preview` slot, which draws what it is given and nothing when it is empty, so the layout does not know editor preview exists (`src/platform/payload/site/LivePreviewListener.client.tsx`, #1864, #1866).
- **`LoadMore`** loads the next page by cursor shortly before the end for 4 pages (`AUTO_LOAD_PAGES`), then the reader clicks; the button is a real link to the next numbered page, so it works without JavaScript (`LoadMore.client.tsx`).
- **`useSiteDay`** gives a part of a page today's date in the site's zone, whatever zone the reader is in. A public page is a kept copy, so the day written into it may be over: the hook starts from that day, takes the browser's once the page is running, and looks again when the reader comes back to the tab; it never goes back before the day the page was built (`siteDay.client.ts`, #2291). The timelines of the [Rich-text adapter](../../richtext/README.md) use it.

## Shared pieces it uses

- `/api/version` (`src/app/(frontend)/api/version/route.ts`).

## Rules and the tests that protect them

- `LoadMore` stays a real link to the next numbered page so it works without JavaScript (`LoadMore.client.test.tsx`).
- **The progress bar never flashes and never hangs:** nothing before the delay, `aria-busy` only while it shows, a move cleared on a restored page, and many moves counted as one (`NavigationProgress.client.test.tsx`, `navigationPending.client.test.ts`); every route link reports its wait, a tapped menu link too, a link to the page already open starts nothing, and a caller's `onNavigate` can still cancel the move (`RouteLink.client.test.tsx`, `AppLink.test.tsx`); a slow move on a phone and a desktop, the placeholder, a quick move with no bar, no bar for the logo tapped on Home, and reduced motion in a real browser (`e2e/navigationProgress.spec.ts`).
- **A kept page shows today, not the day it was built:** ten days later, left open overnight, and for readers in far-off zones, in a real browser (`e2e/timelineMarks.spec.ts`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
