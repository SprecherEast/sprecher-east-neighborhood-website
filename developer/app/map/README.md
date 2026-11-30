---
name: System map
type: feature
summary: 'interactive map of the application and how we work, on the developer site.'
aliases: ['system map', 'knowledge map page', 'map page']
relationships: []
---

# System map

The page at `/map/` on the developer site: every part of the application and of how the team works as a node, and every relationship as a line, drawn from the scanner's graph. Read the scanner's own description in [tooling](../../../docs/project/tooling.md) and the developer site in [hosting](../../../docs/project/hosting.md).

## How the pieces link

- **Data:** `page.tsx` reads the graph file that `npm run knowledge:map` generates (git-ignored build output) once, when the page is exported (`readGraphFile.ts`), and hands it, with markdown marks stripped from every name and summary (`plain.ts`), to the client component `SystemMap.client.tsx`. Nothing is fetched when the page is viewed (`SystemMap.test.tsx`). The graph is build output: `npm run developer:build` (and `developer:dev`) run `npm run knowledge:map` first (`package.json`).
- **Model:** `model.ts` turns the graph into positions, the `contains` tree and each node's relationships. `clusters.ts` groups the parts by the area the scanner gave them (a part with none joins the nearest area above it, the rest "Other parts"), names each in title case, and splits each area into groups: the branches of its tree, or the parts of one kind where they hang straight off the area. `oklab.ts` gives the areas colours as different from each other as the theme allows: spread around the hue circle from the theme's own chart colours in OKLab, each at 3:1 or better against the page. `view.ts` derives what is drawn: one node per closed area, sized by its parts, or the parts of an open one; a relationship into a closed area is carried to it, and lines between the same two nodes on one layer add up. `kinds.ts` sorts the node types into a few kinds, each with a colour of its own.
- **Drawing:** the graph library [react-force-graph](https://github.com/vasturiano/react-force-graph) (MIT, by vasturiano): `react-force-graph-2d` for the flat view (`Graph2D.client.tsx`), and `react-force-graph-3d` with three.js for the depth view (`Graph3D.client.tsx`), both loaded on the client only with `next/dynamic`, the 3D one only when the reader picks it. The library brings the force layout, zoom, pan, drag, hit-testing and the light that travels along lines; this folder adds the looks and the forces: `paint2d.ts` (glossy spheres, the soft ground under an open area, names on pills), `three3d.ts` (the same spheres as three.js objects, restyled in place) and `declutter3d.ts` (the 3D names), `linkLook.ts` (line colour, width, light and arrowheads), `labelPlan.ts` (which names are drawn, and where), `forces.ts` (the layout's forces), `fitView.ts` and `fit3d.ts` (framing). `graphTypes.ts` is what the page asks of either view.
- **Around the drawing:** `MapView.client.tsx` sizes the graph to the room the side panels and the phone sheets leave (`useFraming.ts`), carries positions over when the view changes, lets only a mouse hover (`hoverGate.ts`), and runs the camera (`useCamera.ts`) and the idling (`useIdle.ts`). The theme's colours are read in `usePalette.ts` (`palette.ts`).
- **Panels:** `ControlsPanel` with `SearchBlock` (the counts, the search and its results, and on a narrow screen the breadcrumb, all shown even when the panel is reduced) and `LeftPanel` (2D or 3D, the relationship switches, the area switches in `ModulesSection`, the actions in `ViewSection`, the legend where it cannot dock); `DetailsSheet` (tabs: overview, uses, used by, fields), inside `FloatingPanel`, which drags, resizes, reduces and closes, and is a sheet along the top or bottom on a phone. The legend (`Legends`) docks along the bottom from 64rem (`LegendDock`). `Breadcrumb` floats along the top from 1280 px. Every floating surface uses the kit's `GLASS_SURFACE`.

## Behaviors and events

- Opens on the areas, one node each, sized by how many parts it holds and drawn in its own colour with a dashed ring that says there is more inside. Areas that depend on each other a lot settle side by side (`forces.ts`), and the layout is shaped to the screen, taller on a phone.
- A click or tap on an area opens it in place: its parts spread out from where it stood, on a soft ground of its colour, in a few groups (its branches, or its parts of one kind), and the camera frames them. The breadcrumb's "All areas" closes every area; the area's close button closes that one, and its name frames it. "Open all" and "Close all" do it for every area.
- A click on a part focuses it: only the part, its direct neighbours on screen and the lines between them stay lit; everything else fades to a tenth (`focus.ts`). Light travels along the lit lines from the part that depends toward what it depends on; with reduced motion, or once the reader has been still for eight seconds, the light stops and the lit lines carry arrowheads instead (`linkLook.ts`, `useIdle.ts`). On a mouse, hovering does the same until something is selected, with a small card beside the pointer. A touch or a pen never hovers, and after a click the hover waits until the pointer really moves, so the part that slides under a still cursor or finger when an area opens is not taken for one (`hoverGate.ts`).
- The details list the part's neighbours on two tabs, "Uses" and "Used by", the most connected first, at most twelve until "+N more" is pressed, grouped by relationship (`DetailsConnections.tsx`).
- Names are drawn for the areas, the selected part and its neighbours, and, close up, the parts of an open area, on pills of one size on screen. Each tries below, above, right and left of its node, then the same further out with a leader line, staying on screen and off other names and lit nodes, the most important first (`labelPlan.ts`). Every area on the overview and every lit neighbour is always named; while an area is open, the other areas' names give way where there is no room. In 3D the names keep one size on screen, are drawn over the spheres, and one that would cover another is hidden, re-placed whenever the camera or the layout moves (`declutter3d.ts`).
- Search finds parts by name, alias, path, field, fact or type as the reader types: an exact name first, then names that start with it, then names with it at a word's start; on an equal match a part named by its own name comes before a rule or a note named by a sentence, and shorter names first. Each result says its type and area, so two parts with the same name are told apart. Picking one (or Enter for the first) opens its area, selects it and flies the camera to it with its neighbours (`search.ts`, `useCamera.ts`). `/` puts the focus in the search box at once, so the next key typed lands in it.
- The camera moves on every selection and every area opened or closed, and makes the same move again more exactly once the layout settles, and when the drawing changes size, unless the reader has panned or zoomed since (`useCamera.ts`). It frames what it shows with each node's size and name inside the part of the drawing nothing floats over: the legend, a folded panel bar, the breadcrumb (`data-map-overlay`, `fitView.ts`; in 3D, `fit3d.ts`). Reduced motion makes it jump.
- Dragging a node pulls its links along and the layout settles again when it is let go; with "Keep parts where I drop them" on, it stays where it was dropped, and Unpin frees every node. In 3D the background orbits.
- The legend names only the kinds and line types in scope: around the selected part, else in the open areas; on the overview it folds to its title, since the areas are named on the map. It opens by itself when there is something to explain (`legendVocabulary`, `LegendDock`).
- T traces the shortest path between the selected part and the next one picked, lit like a focus (`path.ts`, `routeFocus.ts`, `useTrace.ts`). The keys are listed once in `shortcuts.ts`, which the help dialog also shows. A focused button, tab, switch or handle keeps Enter, Space and the arrow keys for itself (`keyTarget.ts`).
- "Open note" and "Open on GitHub" link to the files on the main branch; "Open in editor" appears only after the reader saves their checkout folder, which stays on that device (`links.ts`).
- The layout stops after a fixed number of steps; once it has settled and no light travels, drawing stops until the next touch, click, wheel or key (`useIdle.ts`). The 2D canvas and the 3D renderer draw at no more than twice the screen's pixel ratio (`pixelRatio.ts`).
- On a phone the controls are a sheet along the top, reduced to the search, and the details a sheet along the bottom; the map is drawn between them (`useFraming.ts`). Below 1200 px the controls fold to their title bar while the details are open. Wherever the pointer is a finger (`pointer: coarse`, a tablet too), every control is 44 px, and the panels' resize handle is a 44 px grip at the bottom corner (`touch.ts`). The details' title wraps onto a second line instead of being cut off.

## Shared pieces it uses

- The UI kit: `Button`, `Switch`, `SegmentedControl`, `Field`, `Tabs`, `Dialog`, `Badge`, `Text`, `Disclosure`, `GLASS_SURFACE`; the theme tokens only (the drawing reads them as custom properties, `palette.ts`).
- The packages `react-force-graph-2d`, `react-force-graph-3d`, `three` and `d3-force-3d` (the library's force engine, for the collision and centring forces), as dev dependencies: only the developer build uses them.

## Rules and the tests that protect them

- The map opens on one node per area; opening one shows its parts with the lines to the areas around it, and lines that join the same two nodes add up (`view.test.ts`, `clusters.test.ts`).
- A focus lights one hop only, and the details show at most twelve neighbours each way before "+N more" (`focus.test.ts`, `SystemMap.test.tsx`).
- Light travels only on lit lines and only while motion is allowed; otherwise lit lines carry arrowheads (`linkLook.test.ts`).
- Faded nodes are never named (`labelPlan.test.ts`).
- Every kind has a colour of its own; 26 areas get colours at least 0.06 apart in OKLab and at 3:1 against the page, light and dark (`oklab.test.ts`); every layer has a colour-and-stripe of its own, and the layers on at opening each a hue of their own (`kinds.test.ts`, `style.test.ts`).
- Names try other places before giving up, stay on screen, and the required ones are always shown (`labelPlan.test.ts`); the camera frames nodes with their names inside the uncovered room, in 2D and 3D (`fitView.test.ts`, `fit3d.test.ts`); only a mouse hovers (`hoverGate.test.ts`); exact and prefix names rank above sentences (`search.test.ts`).
- Every colour the map draws with has at least 3:1 contrast with the page in the light and the dark theme (`palette.contrast.test.ts`).
- The pixel ratio is capped at two (`pixelRatio.test.ts`).
- The page passes an axe check, and every control works from the keyboard (`SystemMap.test.tsx`, `SystemMap.keyboard.test.tsx`).

## Boundaries

- Lives in `developer/`, so the site's own build never compiles it and `src/` never imports it; it imports the UI kit and the theme from `src/platform/`. The developer site's publish step lists `map/` among the pages it allows (`ops/developer-site-check.sh`).

## Decisions

Issue #1463 (the page, built from the written description only; the owner chose react-force-graph over our own canvas engine on 2026-11-30), #1462 (the scanner) and #1581 (the graph is not committed).

## Known gaps

- The "what changed" view and the open-issue snapshot (`npm run knowledge:map -- --extras`) are not on the page yet.
- The overview map of the whole graph (a minimap) is not drawn: the graph library has none.
- In 3D the arrow keys do not pan.
