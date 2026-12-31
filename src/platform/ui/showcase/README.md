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
- **`/showcase/` is the way in** (`developer/app/showcase/page.tsx`, #1533): by group, a panel for each page that has something to show, with a small preview (the first example of its first component, to look at), its name, one line and how many examples it holds. The components with no example yet are named once, in a closed list at the end.
- **Each component is on one page** (`developer/app/showcase/[slug]/`, `developer/app/shell/showcasePages.ts`, #1534). One with at least three examples and something to set has a page of its own (`/showcase/button/`); the others of a group share the group's page ("More badges"), so a checkbox does not stand alone. The page is worked out from the index, never written by hand, so a component moves to its own page when its examples grow. Every component and configuration has an address (`/showcase/button/#button--sizes`), and the one a link lands on gets a ring (a component with the page to itself does not: all of it is its own). A client example is part of the built page too, so nothing grows under a link that has just landed (`drawn.server.test.tsx`): the page hands it to a client component by reference, so its code comes with the page's own scripts, all at once (`pageExample.tsx`, which only that page imports, so the landing page does not wait for it; the browser may fetch it ahead for the next page).
- **A component's part of a page** has its examples on the wide side and what can be set on it on the narrow one, in one column where there is no room for two: each property's name, its options, whether it is required, and the first sentence of the comment above it. Its description is the first sentence of the comment right above its export; a test fails when there is none, or when one of these is not in American spelling. A few options kept in a type with a name of its own read "data" for now, because the index holds only the name (#2251). A button opens the files that use it over the page (`PopoverMenu`'s `list`); the old gallery's own files are left out of that count.
- **An example can be tried** (`LiveExample.client.tsx`): it works as it does on the site, its `settings` are controls beside it that change it at once, "Start over" brings back how it began (a closed notice too), and "Code" shows the source it was drawn from. A setting named after a variant offers only options the component declares, and the `Default` example offers every one; `LiveExample.client.test.tsx` compares them. An example that remembers being closed is forgotten when it starts over and when the visitor leaves, so its preview is never empty. An example whose settings change is drawn in the browser: a server one's code is loaded at the first change, a client one's is there already. "Start over" shows once the example was used (passing through with the Tab key is not use) and hands focus to the example's card as it goes away.
- **A preview cannot disturb the page:** its box is `inert` (no focus, press or reading out) and clips what it draws, and one taller or wider than the box is shown whole, smaller; it is centered by what it draws, once more when a font arrives late, and no style of the box reaches the example's own elements; it is drawn, and a client example's code loaded, only when it comes near the screen; one whose load or drawing fails in the browser leaves "This example did not load." in its place, and so does an example on a page that fails to draw, or to load once a setting changed ("Start over" asks for it again). A server example that throws deep inside is caught before merge by `examples.server.test.ts`; past that, the developer pages' build stops and the published ones stay.
- **The side navigation** beside it reads the same index: groups that open and close, and a search box that filters by component or configuration name as you type, where Enter jumps to the best match; a component that has the open page to itself is marked and brought into view, and a page that a group shares opens that group. Below `lg` it is in the header's menu (`developer/app/shell/`, #1531).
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
