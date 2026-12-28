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
- **`/showcase/` shows every component** of the index by group, each in a panel of its own (`developer/app/showcase/`, #1533): what it is in one line (the first sentence of the comment right above its export; a test fails when there is none), a link to its code, its configurations by name, and how many files use it, which opens the list over the page (`PopoverMenu`'s `list`), so no panel changes its height. The old component gallery's own files are left out of the count: they show every component, so they would raise each number. A component with examples has a small preview on top: its first example, to look at. In each group they come first; the rest stand under one line that counts them ("7 not in the showcase yet"), without a preview box, and on a phone each is one compact row: its name, its use count and the link. The panel and each configuration have an anchor of their own (`#badge`, `#badge--sizes`), and the one a link lands on stands out. Each component's own page comes with #1534.
- **A preview cannot disturb the page:** its box is `inert` (no focus, press or reading out) and clips what it draws, and one taller or wider than the box is shown whole, smaller; it is centered by what it draws, once more when a font arrives late, and no style of the box reaches the example's own elements; it is drawn, and a client example's code loaded, only when it comes near the screen; one whose load or drawing fails in the browser leaves "This preview did not load." in its place. A server example that throws deep inside is caught before merge by `examples.server.test.ts`; past that, the developer pages' build stops and the published ones stay.
- **The side navigation** beside it reads the same index: groups that open and close, and a search box that filters by component or configuration name as you type, where Enter jumps to the best match. Below `lg` it is in the header's menu (`developer/app/shell/`, #1531).
- **Showcase examples** (#1532, epic #1528): the native showcase that replaces both is built from a `*.examples.tsx` file beside each component (and a `*.examples.client.tsx` for an example with a handler or state; `defineExample` in `example.ts`), from `docs/reference/showcase-index.json` and from the import map `developer/app/showcase/showcaseRegistry.ts` (beside the showcase, outside the UI kit, #1766), which `npm run docs:generate` builds from the types, the imports and those files (not in git; `npm test`, `npm run dev`, `npm run build` and `npm run typecheck` build it first when it is missing). The format, and what an example may not do, is in [showcase-examples.md](../../../../docs/ui/showcase-examples.md); `examples.test.tsx` renders every example with axe and `examples.server.test.ts` draws the server ones with the framework's server renderer.

## Shared pieces it uses

- `src/platform/ui/testing/` (axe, server rendering and handler fixtures) and `.storybook/`.

## Rules and the tests that protect them

- Every example is rendered with axe by `examples.test.tsx` and the server ones by `examples.server.test.ts`.

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); epic #1528.

## Known gaps

- None known.
