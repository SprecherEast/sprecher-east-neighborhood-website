---
name: 'Page behaviors'
type: feature
summary: 'version check, page-move progress bar, load more, admin bar, live preview.'
aliases: ['version check', 'progress bar', 'loading bar', 'load more', 'admin bar']
relationships: []
---

# Page behaviors

The kit parts that act on the page as a whole. Props, variants and where each is used: [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `AppLink` ([actions](../actions/README.md)) places `LinkPending` in every route link; it and later the moves started from code (#1967) report to one store (`navigationPending.client.ts`), which `NavigationProgress` reads. The pages built on each visit show a `PagePlaceholder` ([toast, alerts and progress](../notices/README.md)) while the bar runs.
- `VersionCheck` shows its prompt as a `Toast` ([toast, alerts and progress](../notices/README.md)); `AdminBar` reads `isStaffRole` from the [Shared kernel](../../lib/README.md).

## Behaviors and events

- **`VersionCheck`** (root layout) polls `/api/version` every 30 s while the reader is active and the tab visible; a different build shows a toast with Refresh that stays until closed; a dismissed build is not offered again; nothing happens when the server reports `development` (`VersionCheck.client.tsx`, `src/app/(frontend)/api/version/route.ts`, #1378).
- **`NavigationProgress`** (root layout, #1966) is a 3 px bar in the primary color along the top of the screen, above the sticky header, while a page move is on its way: it shows only after 150 ms (`NAVIGATION_PROGRESS_DELAY_MS`), so a quick move shows nothing; it creeps toward the end ever slower (`nav-progress-grow`), then fills and fades when the page arrives. For a reader who asked for less motion it is still and full width. It is hidden from screen readers; while it shows, `<main>` carries `aria-busy`, and Next.js announces the new page. It also covers the slowest wait: a tab left open across a site update reloads the whole page on its next tap, and the bar stays until the browser leaves. When the browser restores a page from its back and forward cache, a move left over is forgotten (`NavigationProgress.client.tsx`).
- **`LinkPending`** sits inside every route link (`AppLink`) and reports Next.js's `useLinkStatus` to the store; it draws nothing. A link whose page is already prefetched never reports a wait (`LinkPending.client.tsx`).
- **`AdminBar`** is always mounted but hidden until Payload's bar reports a signed-in admin or editor; `LivePreviewListener` refreshes the page when the editor saves in Live Preview, mounted only in draft mode (`AdminBar.client.tsx`, #203).
- **`LoadMore`** loads the next page by cursor shortly before the end for 4 pages (`AUTO_LOAD_PAGES`), then the reader clicks; the button is a real link to the next numbered page, so it works without JavaScript (`LoadMore.client.tsx`).

## Shared pieces it uses

- `/api/version` (`src/app/(frontend)/api/version/route.ts`) and `src/platform/payload/roles.ts`.

## Rules and the tests that protect them

- `LoadMore` stays a real link to the next numbered page so it works without JavaScript (`LoadMore.client.test.tsx`).
- **The progress bar never flashes and never hangs:** nothing before the delay, `aria-busy` only while it shows, a move cleared on a restored page, and many moves counted as one (`NavigationProgress.client.test.tsx`, `navigationPending.client.test.ts`); every route link reports its wait (`AppLink.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
