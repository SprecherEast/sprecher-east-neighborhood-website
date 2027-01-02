---
name: 'Showcase'
type: feature
summary: 'Storybook, the native showcase and the examples files.'
aliases: ['storybook', 'showcase examples']
relationships: []
---

# Showcase

How the kit is shown: Storybook, and the native showcase built from an examples file beside each component. The format of an example: [showcase examples](../../../../docs/ui/showcase-examples.md).

## How the pieces link

- Each component has an examples file beside it, which is the one source of what the showcase shows, what the tests render and what the generated index lists (#1532, epic #1528). The format and the limits on what an example may do are in [showcase-examples.md](../../../../docs/ui/showcase-examples.md).

## Behaviors and events

- `npm run storybook` opens the component showcase (Storybook, #1424): each component has a `*.stories.tsx` beside it, drawn with the site's own `globals.css` and fonts, with a theme switch (every folder in `src/themes/`), a light/dark switch and the six widths of the [responsive table](../../../../docs/guidelines/nextjs-tailwind.md#responsive-design--6-viewport-testing). Setup and its checks are in `.storybook/` (`viewports.test.ts`, `themes.test.ts`, `fonts.test.ts`).
- It is public at https://dev.sprechereast.com/storybook/index.html (`/showcase/` is the native showcase's page, #1528), rebuilt by every production deploy; a preview that changes a story or a shared component gets its own copy ([`ops/developer-site.md`](../../../../ops/developer-site.md), #1459). Stories cover only part of the kit; the old gallery stays until the rest has them.
- **Showcase examples** (#1532, epic #1528): the native showcase that replaces both is built from a `*.examples.tsx` file beside each component (and a `*.examples.client.tsx` for an example with a handler or state; `defineExample` in `example.ts`), from `docs/reference/showcase-index.json` and from the import map `developer/app/showcase/showcaseRegistry.ts` (beside the showcase, outside the UI kit, #1766), which `npm run docs:generate` builds from the types, the imports and those files (not in git; `npm test`, `npm run dev`, `npm run build` and `npm run typecheck` build it first when it is missing). The format, and what an example may not do, is in [showcase-examples.md](../../../../docs/ui/showcase-examples.md); `examples.test.tsx` renders every example with axe and `examples.server.test.ts` draws the server ones with the framework's server renderer.
- **The showcase page** (#2261, #2268): `/showcase/` on the developer site opens on a few main components (`FIRST_SHOWN` in `shortList.ts`) and links to a page for each group, `/showcase/<group>/`, which holds all of the group's components (#2276); an old `/showcase/#<group>` address lands on that link. The main components are what the kit's pieces are grouped under. Each is the real component, with the site's own words where a page has them and a sample where none does, form fields that change it as you look (`developer/app/showcase/live/Playground.client.tsx`), and a link to a page that uses it (`usedOn.ts`). Two more groups have a page: three headers put together from the components, and what is not on the list and could merge or move beside its page: no component changes because of it. The groups are written by hand in `developer/app/showcase/shortList.ts`, and every count is worked out from them. It has no code samples. Colors, corners and fonts come from the theme; the pictures are site content, which a theme does not set.

## Shared pieces it uses

- `src/platform/ui/testing/` (axe, server rendering and handler fixtures) and `.storybook/`.

## Rules and the tests that protect them

- Every example is rendered with axe by `examples.test.tsx` and the server ones by `examples.server.test.ts`.
- Every component in the showcase index is in exactly one group of the showcase: `developer/app/showcase/shortList.test.ts` fails when a component is added or removed and the list isn't.
- The showcase's scripts stay off the main site: `developer/isolation.test.ts` fails when a file in `src/` names a path into `developer/`, in an import, a style or an address (#2268).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); epic #1528.

## Known gaps

- Some components can't be shown without a change to the component or the reader: `Form`, `DateBadge`, `RouteDialog`, `BillToastSlot`, `JsonLd` (its `data` prop), and the `action` of `Field` and `Toast` (the reader reads an attribute of either name as an address); #2165.
- The same holds for `DateTime`, `PageHeader`, `FeaturedImage`, `Media`, `ImageMedia`, `VideoMedia`, `Figure`, `Breadcrumbs`, `PageBackdrop`, `BandBackdrop` and `ArticlePage`, which reach the environment and so are off the safe list, and for the `action` of `EmptyState`; #2170.
- `VersionCheck`, `NavigationProgress` and `LinkPending` draw only while something is happening (a new release, a page move), which an example can't bring about; #2172.
