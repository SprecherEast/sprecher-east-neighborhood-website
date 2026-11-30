---
name: System map
type: feature
summary: 'interactive map of the application and how we work, on the developer site.'
aliases: ['system map', 'knowledge map page', 'map page']
relationships: []
---

# System map

The page at `/map/` on the developer site: every part of the application and of how the team works, drawn from the scanner's graph as a drill-down, from one root node to the domains, their areas and their parts. Read the scanner's own description in [tooling](../../../docs/project/tooling.md) and the developer site in [hosting](../../../docs/project/hosting.md).

## How the pieces link

- **Data:** `page.tsx` reads the graph file that `npm run knowledge:map` generates (git-ignored build output) once, when the page is exported (`readGraphFile.ts`), and hands it, with markdown marks stripped from every name and summary (`plain.ts`), to the client component `SystemMap.client.tsx`. Nothing is fetched when the page is viewed (`SystemMap.test.tsx`). `npm run developer:build` (and `developer:dev`) run `npm run knowledge:map` first (`package.json`). The scanner names every endpoint's HTTP verbs and reads what it takes and answers from its source (`scripts/knowledge-map/payloads.mjs`), and keeps the issues each note cites.
- **Model:** `model.ts` turns the graph into positions, the `contains` tree and each node's relationships. `clusters.ts` groups the parts into areas by the area the scanner gave them, names each (`areaName`: a capital first letter, acronyms in capitals) and splits each area into groups (a branch of its tree, headed by its hub, or the loose parts of one kind). `domains.ts` puts the areas into a few domains by the kind of folder each comes from (the site's modules, the platform, how we work, libraries and jobs) under one root, the site's own node. `view.ts` derives what is drawn (`viewLinks.ts` carries each relationship to the nearest node drawn on each side); `reveal.ts` says which endpoints and tables are drawn; `carry.ts` keeps positions when the view changes. `kinds.ts` sorts the node types into a few kinds; `oklab.ts` spreads the domains' colours from the theme's chart colours.
- **Drawing:** the graph library [react-force-graph](https://github.com/vasturiano/react-force-graph) (MIT): `react-force-graph-2d` for the flat view (`Graph2D.client.tsx`), and `react-force-graph-3d` with three.js for the depth view (`Graph3D.client.tsx`), both loaded on the client only with `next/dynamic`, the 3D one only when the reader picks it. The library brings the force layout, zoom, pan, drag, hit-testing and the light that travels along lines; this folder adds `paint2d.ts` (glowing dots, rings, badges), `labels2d.ts` and `groups.ts` (names and group names), `three3d.ts` and `declutter3d.ts` (3D), `linkLook.ts` (lines), `labelPlan.ts` (where names go), `forces.ts` (the layout, organic or mind map), `fitView.ts` and `fit3d.ts` (framing), and `minimap.ts` with `Minimap.client.tsx` (the overview).
- **Around the drawing:** `MapView.client.tsx` sizes the graph to the room the panels leave (`useFraming.ts`), lets only a mouse hover (`hoverGate.ts`), runs the camera (`useCamera.ts`) and the idling (`useIdle.ts`), and shows the overview. The map's root takes the theme's dark colours (`data-theme="dark"`), read by `usePalette.ts` (`palette.ts`), on a deep blue glow in the theme's info colour (`map.css`).
- **State:** `useMapState.ts` holds what is shown and picked; `useDrill.ts` how far the map is opened (the root, the domains, the areas), which areas are off, and the endpoint and table switches.
- **Panels:** `ControlsPanel` with `SearchBlock` (the counts, the search and its results, and on a narrow screen the breadcrumb) and `LeftPanel` (the layout, the relationship switches with their line samples, `RevealSection` for tables and endpoints, the domain chips in `ModulesSection`, the view buttons in `ViewSection`, the legend where it cannot dock); `DetailsSheet` (sections by what is picked: `details.ts` for a part, `detailsHubs.ts` for the root, a domain or an area, drawn by `DetailsBody.tsx`, `DetailsBlocks.tsx` and `FieldCards.tsx`), inside `FloatingPanel`, which drags, resizes, reduces and closes, and is a sheet on a phone. The legend (`Legends`) docks along the bottom from 64rem (`LegendDock`). `Breadcrumb` floats along the top from 1280 px. Every floating surface uses the kit's `GLASS_SURFACE`.

## Behaviors and events

- Opens on the root alone, a glowing node with a dashed ring that says there is more inside. A click opens it: the domains, each in its own colour, joined to it. A click on a domain shows its areas, each with a badge counting its parts; a click on an area shows its parts around it. A click on an open node closes it. Every open node stays as the hub of what it opened, and lines between areas show how they depend on each other.
- "Database tables" and "API endpoints" draw those parts in the open areas, each with a "busy only" switch (five relationships or more); with the switch on, the tables and endpoints of the selected part fan out around it even where their area is closed (`reveal.ts`).
- A click on any node selects it and fills the details: only it, its direct neighbours and the lines between them stay lit; the rest stays visible, dim (`focus.ts`). Light travels along the lit lines from the part that depends toward what it depends on; with reduced motion, or once the reader has been still for eight seconds, the lit lines carry arrowheads instead (`linkLook.ts`, `useIdle.ts`). The lines of the drill-down run straight in the colour of what they open; relationships curve, each layer in its own colour and stripe.
- **The details** show, for a part: chips for its type and domain, its summary and actions (Center, Trace path, Open in editor once the checkout folder is saved, GitHub), then At a glance (route, id, area, file and the scanner's facts), Size tiles that jump to their section (watch-outs tinted), its relationships (Uses, Used by, Shares data with, Mentions, Mentioned in), Also called, Database tables, Endpoints, Fields (a bar of the kinds of data with a filter chip per kind, then a card per field), Referenced by, Watch out and Issues. An endpoint shows its HTTP verbs, what it answers with and what it takes (a REST endpoint, the documents of its table). The root shows the map's size, its domains and the most connected parts; a domain its areas and the domains it is joined to; an area its parts by how connected they are and what they have in common. A section with nothing in it is not shown.
- Names: the root, the domains and, while no area is open, the areas are always named; around a selected part every lit neighbour is named; a long name is cut with an ellipsis. Names are light text on a soft shadow, beside their node, never over another name, a margin inside the room nothing floats over, each keeping its side while it is free (`labelPlan.ts`). In an open area each group is named over it where there is room (`labels2d.ts`). In 3D the names sit beside their spheres in the same way (`declutter3d.ts`).
- Search finds parts by name, alias, path, field, fact or type as the reader types (`search.ts`); the results open as a list under the field: a dot of the kind, the name, its area, and a tag of what it is. The arrow keys move the highlight, Enter or a click picks it: the way down to it opens, the camera flies to it and the details fill. `/` puts the focus in the search box at once.
- "Organic" lets the forces settle the map; "Mind map" holds each level on a ring of its own around the root (`forces.ts`). The camera moves on every selection and every node opened or closed, and again once the layout settles or the drawing changes size, unless the reader has panned or zoomed since (`useCamera.ts`); it frames what it shows inside the part nothing floats over (`fitView.ts`, `fit3d.ts`).
- The overview at the bottom right (flat view, from 48rem) shows the whole map with a rectangle for the part on screen; a click or a drag in it moves the view there. It redraws only when the camera or the layout moves.
- The legend is one compact row: the node marks (area, part, opens on a click, has watch-outs, uses) and the kinds and line types in scope. It folds to its title on the overview and opens by itself when there is something to explain; where it cannot dock, the details keep it at their foot.
- The domain chips switch a domain off and on; Shift-click shows one alone, and again shows every domain. The view buttons and keys: Expand all (E), Collapse (C), Fit view (F), Unpin all (U), Full screen (Z), How to use (?), the layout (L), 2D or 3D (D), trace a path (T); listed once in `shortcuts.ts`, which the help also shows. A focused control keeps Enter, Space and the arrow keys (`keyTarget.ts`).
- The layout stops after a fixed number of steps; once it has settled and no light travels, drawing stops until the next touch, click, wheel or key (`useIdle.ts`). The 2D canvas and the 3D renderer draw at the screen's pixel ratio, up to twice; the 2D library reads it from the window, so it is capped there while the 2D map is shown and the browser's own property is put back exactly when it goes (`pixelRatio.ts`).
- On a phone the controls are a sheet along the top, reduced to the search, and the details a sheet along the bottom. Wherever the pointer is a finger, every control is 44 px (`touch.ts`).

## Shared pieces it uses

- The UI kit: `Button`, `Switch`, `SegmentedControl`, `Field`, `Dialog`, `Badge`, `Text`, `Disclosure`, `GLASS_SURFACE`; theme tokens only.
- The packages `react-force-graph-2d`, `react-force-graph-3d`, `three` and `d3-force-3d` (the library's force engine), as dev dependencies: only the developer build uses them. The 3D library's camera needs release 25 or later of the tween library (tween.js), which `package.json` gives it through an `overrides` entry for `three-render-objects` alone.

## Rules and the tests that protect them

- The map opens on the root; each level opens what it holds; endpoints and tables follow their switches; relationships add up between the nodes drawn (`view.test.ts`, `domains.test.ts`, `reveal.test.ts`, `carry.test.ts`).
- The details show per type only the sections with something in them (`details.test.ts`, `SystemMap.test.tsx`).
- A focus lights one hop only (`focus.test.ts`); light travels only on lit lines and only while motion is allowed (`linkLook.test.ts`).
- Faded nodes are never named and are drawn small (`labelPlan.test.ts`, `paint2d.test.ts`, `three3d.test.ts`); names keep their side and stay inside the free room (`labelPlan.test.ts`).
- An open area's groups settle apart and are named (`groups.test.ts`, `forces.test.ts`, `clusters.test.ts`); the mind map holds each level on its ring (`forces.test.ts`).
- The overview fits the whole map and turns a click into a point of the graph (`minimap.test.ts`); the camera frames inside the free room in 2D and 3D (`fitView.test.ts`, `fit3d.test.ts`).
- Every colour the map draws with has at least 3:1 contrast with the page (`palette.contrast.test.ts`, `oklab.test.ts`).
- The pixel ratio is capped at two and the browser's own is put back (`pixelRatio.test.ts`); a camera move that cancels one still flying works with the tween library the 3D library resolves (`tween3d.test.ts`).
- The page passes an axe check, and every control works from the keyboard, the search list too (`SystemMap.test.tsx`, `SystemMap.keyboard.test.tsx`).

## Boundaries

- Lives in `developer/`, so the site's own build never compiles it and `src/` never imports it; it imports the UI kit and the theme from `src/platform/`. The developer site's publish step lists `map/` among the pages it allows (`ops/developer-site-check.sh`).

## Decisions

Issue #1463 (the page; the owner chose react-force-graph on 2026-11-30, and the same day the drill-down from one root, the per-type details and the dark blue look), #1462 (the scanner) and #1581 (the graph is not committed).

## Known gaps

- The "what changed" view and the open-issue snapshot (`npm run knowledge:map -- --extras`) are not on the page yet.
- How to reach a screen, which shared pieces a part should use but does not, and a field's source line are not in the scanner's graph, so the details do not show them.
- In 3D the arrow keys do not pan and there is no overview.
