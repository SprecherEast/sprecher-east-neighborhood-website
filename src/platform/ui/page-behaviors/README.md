---
name: 'Page behaviors'
type: feature
summary: 'version check, load more, admin bar, live preview.'
aliases: ['version check', 'load more', 'admin bar']
relationships: []
---

# Page behaviors

The kit parts that act on the page as a whole. Props, variants and where each is used: [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `VersionCheck` shows its prompt as a `Toast` ([toast, alerts and progress](../notices/README.md)); `AdminBar` reads `isStaffRole` from [Payload adapter kit](../../payload/README.md).

## Behaviors and events

- **`VersionCheck`** (root layout) polls `/api/version` every 30 s while the reader is active and the tab visible; a different build shows a toast with Refresh that stays until closed; a dismissed build is not offered again; nothing happens when the server reports `development` (`VersionCheck.client.tsx`, `src/app/(frontend)/api/version/route.ts`, #1378).
- **`AdminBar`** is always mounted but hidden until Payload's bar reports a signed-in admin or editor; `LivePreviewListener` refreshes the page when the editor saves in Live Preview, mounted only in draft mode (`AdminBar.client.tsx`, #203).
- **`LoadMore`** loads the next page by cursor shortly before the end for 4 pages (`AUTO_LOAD_PAGES`), then the reader clicks; the button is a real link to the next numbered page, so it works without JavaScript (`LoadMore.client.tsx`).

## Shared pieces it uses

- `/api/version` (`src/app/(frontend)/api/version/route.ts`) and `src/platform/payload/roles.ts`.

## Rules and the tests that protect them

- `LoadMore` stays a real link to the next numbered page so it works without JavaScript (`LoadMore.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
