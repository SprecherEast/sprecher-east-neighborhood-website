# Placement: business areas, layers and entry files

Read this when you add a feature, start a business area, or move code into one. The model is
[decision 0026](../../../../docs/architecture/decisions/0026-architecture-model.md); the [architecture map](../../../../docs/architecture/README.md) applies it,
and naming is in the [conventions](../../../../docs/architecture/conventions.md). The folder is
`src/modules/`; in prose it is a business area.

## Which business area?

Pick the business area that owns the idea, using the
[business areas table](../../../../docs/architecture/README.md#business-areas) and the
[glossary](../../../../docs/architecture/glossary.md). If two areas both seem to own it, the one
whose rules decide the outcome owns it; the other only shows it. Nothing fits? Ask on the issue
before inventing a new area.

## An area's skeleton

Only create the folders the change needs:

```text
src/modules/events/
  index.ts      contract: types and pure rules from domain/, safe anywhere
  server.ts     composition: import 'server-only'; binds use cases to adapters for the app shell
  actions.ts    server actions: 'use server'; each validates input and calls a use case
  cms.ts        CMS registration: collection and block configs for payload.config.ts
  domain/       core: types, rules and ports in plain TypeScript, tests next to them
  application/  core: use cases; who asks, load, apply rules, return the area's own types
  data/         driven adapter: Local API queries, overrideAccess set, mapped to our types
  cms/          collections, fields, admin parts; hooks, endpoints and MCP tools call a use case
  ui/           driving adapter: components and headless hooks (behavior without markup)
```

Inside an area, import the folder you need directly; entry files are only for code outside it.

## Adding a feature to an area

1. Write the rule in `domain/` with its test first ([tests](tests.md)).
2. Add the query in `data/`, returning the area's own type through a `to…` mapper. In an area on
   its storage port, the use case reaches it through that port; the area's note shows how.
3. Add the use case in `application/`; export it from `server.ts`.
4. Add the component in `ui/`. It renders props and holds no business rule. Behavior that should
   survive a redesign (filters, paging, open and closed) goes in a headless hook.
5. Add a thin page in `src/app/` that calls the use case and renders the component.

## Starting a new business area

A new area changes the model: the nine areas are listed in
[record 1.3](../../../../docs/architecture/decisions/0026-architecture-model.md#13-the-nine-business-areas-bounded-contexts) and in the model file, which lint and
the scanner read. That is an architecture decision, so ask on the issue first. Once it is agreed:

1. Add the area to the record, the model file, the business areas table and the glossary, in the
   same PR.
2. Create `src/modules/<area>/` with only `index.ts` and the folders the first feature needs.
3. Register its `cms.ts` in `payload.config.ts` if it owns collections.

## Composing two areas

Areas never import each other ([0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md)).
Where two areas meet:

- **On a page:** the page in `src/app/` calls both areas and passes the results down as props.
- **In the page builder:** each area exports its block components from its entry file; the
  block registry in `src/app/` maps block types to them and hands the map to `site`'s renderer.
- **In the CMS:** `site`'s `cms.ts` exports a factory that takes the layout blocks;
  `payload.config.ts` passes in the blocks from each area's `cms.ts`.
- **In a shared layout (header, footer):** the layout in `src/app/` renders the other area's
  component and passes it into a slot (a prop such as `accountMenu`).

## Moving code into an area

1. Move the files with `git mv` so history follows.
2. Update the imports to the area's entry files; add exports there as needed.
3. Update Payload admin component paths and run `npm run generate:importmap` if any moved.
4. Remove the old file once nothing imports it; no re-export shims left behind.
5. In `eslint.boundaries.config.mjs`, drop moved pages from `STILL_QUERYING_PAYLOAD`.
6. The site must look and behave the same: run the tests, and screenshot the affected pages.
