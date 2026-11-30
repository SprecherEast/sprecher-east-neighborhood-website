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
- **Model:** `model.ts` turns the graph into positions, the `contains` tree and the module list; `visibility` decides what is drawn from the folded nodes and the modules switched off. `overview.ts` derives what the screen shows from that: the lines on screen (`liftEdges`: a relationship into a folded group is carried up to the group, and lines between the same two nodes become one whose weight adds them up), each node's size (`importanceRadius`: a folded group grows with what it holds), the module colours and the vocabulary the legend lists.
- **Engine, outside React:** `engine.ts` owns the positions, the camera (`cameraRig.ts`) and the frame loop; it draws only while something moves or changes. `arrange.ts` has the two layouts (the mind map is a pure radial tree, the free layout a fixed-step force that settles and stops; both give big nodes room, and both are shaped to the free area the panels leave, taller on a phone and wider on a wide strip, `layoutPlan.ts`), `pointerInput.ts` the mouse, touch and pinch handling, `render.ts` and the `draw*.ts` files the canvas drawing (shaded shapes and glows are drawn once per colour and copied, `sprites.ts`; the background is drawn once per size and theme), `minimap.ts` the overview.
- **Panels:** `ControlsPanel`/`LeftPanel` (the counts and search, which stay shown when the panel is reduced, then layout, relationship and module switches, view buttons), `DetailsPanel` (overview, connections, fields), inside `FloatingPanel`, which drags, resizes, reduces and closes, and is a floating card on a phone. The legend (`Legends`) docks along the bottom from 64rem (`LegendDock`) and sits in the controls below that. Every floating surface uses the kit's `GLASS_SURFACE`.
- **Looks:** `style.ts` gives every node type a shape and a colour, and every relationship layer a colour and a line stripe, both read from the graph's own vocabulary; `palette.ts` reads the colours from the theme's custom properties each time the theme changes.

## Behaviors and events

- Opens on the overview: the site and its first level with every group folded, every module on, and the structure, notes, code, data and API layers on; the other layers are one switch away (`mapState.ts`, `useMapState.ts`). A folded group shows how many parts it holds and its lines to other groups.
- Hovering a node shows a tooltip with how many parts it uses and is used by, and lights up its links, like a selection; a click selects it and opens the details panel; on the lines touching the part in focus, light runs from a part to what it uses, with arrowheads; everything else dims and only the lit parts are named. At rest the lines are thin, faint and close to neutral, with no arrowheads until the view is close, so the parts read first; the site and the modules are the primary types (`style.ts`): only they glow and carry a name on a pill at rest. A double-click or double-tap folds or unfolds what is inside. Dragging a node pulls it with its parts, tugs the parts it links to part of the way (`tug` in `settle.ts`), and on release it springs back home, unless "Keep parts where I drop them" is on, which pins it; right-click unpins (`pointerInput.ts`, `engine.ts`).
- "Only" on a module (or Shift-click its switch) shows that module alone; selecting a hidden part switches its module on and opens the folds above it (`mapState.ts`).
- T traces the shortest path between the selected part and the next one picked (`path.ts`). The keys are listed once in `shortcuts.ts`, which the help dialog also shows. A focused button, tab, switch or handle keeps Enter, Space and the arrow keys for itself (`keyTarget.ts`); the letter shortcuts work wherever the focus is, except in a text field or a dialog.
- "Open note" and "Open on GitHub" link to the files on the main branch; "Open in editor" appears only after the reader saves their checkout folder, which stays on that device (`links.ts`).
- With reduced motion set, nothing breathes, travels or grows in, and the camera jumps instead of flying.
- The details panel starts reduced to its title bar below 64rem wide, where it and the controls would cover the map; "Pin in place" pins the selected part where it is, and the breadcrumb shows from 80rem. "Open in editor" encodes the saved folder in the link.
- Names never sit on a node or a count badge: each tries its sides, then its corners, then a little further out, on screen only, and is left out if none is free; the selected part and, at rest, the root are always named, where they cover least (`labels.ts`). Parts faded behind a focus do not keep names away.
- A tap on the map cancels its own follow-up click, so it never presses a button on the details sheet that opened under the finger (`pointerInput.ts`). The tooltip hides once a part is selected.
- Below 1200 px the controls fold to their title bar while the details are open, and the map takes the room; the controls stop above the footer (`useFraming.ts`, `panelFrame.ts`).
- The legend lists only the node types and relationship layers on screen, with their counts, so it follows the folds and switches (`visibleVocabulary`).
- Selecting a part frames it with its nearest few links, with a margin in proportion to the free space (`camera.ts`).
- The breathing halo and travelling light run only for four seconds after the last interaction; a still map draws nothing, and the canvas draws at no more than twice the screen's pixel ratio.

## Shared pieces it uses

- The UI kit: `Button`, `Switch`, `SegmentedControl`, `Field`, `Tabs`, `Dialog`, `Badge`, `Text`, `Disclosure`; the theme tokens only (the canvas reads them as custom properties). The panel surface and the legend swatches are the page's own, since the kit has no floating panel.

## Rules and the tests that protect them

- The layout never drifts: it is deterministic, takes a fixed number of cooling steps and then stops, and never throws a node far from where it began, even from a module of hundreds of parts (`arrange.test.ts`).
- A relationship into a folded group is drawn to the group, and lines that end up joining the same two nodes add up; the legend counts only what is on screen (`overview.test.ts`).
- Neither layout lets a big node overlap another; on a tall screen both settle taller than wide (`arrange.test.ts`, `layoutPlan.test.ts`).
- A dragged part moves all the way, and what it links to part of the way (`tug.test.ts`).
- Every node type has a shape-and-colour no other type has, and every layer a colour-and-stripe no other layer has (`style.test.ts`).
- Every colour the map draws with has at least 3:1 contrast with the page in the light and the dark theme (`palette.contrast.test.ts`).
- Pinching never jumps when a finger lifts; zoom keeps the point under the pointer still (`camera.test.ts`).
- The page passes an axe check, and every control works from the keyboard (`SystemMap.test.tsx`).

## Boundaries

- Lives in `developer/`, so the site's own build never compiles it and `src/` never imports it; it imports the UI kit and the theme from `src/platform/`. The developer site's publish step lists `map/` among the pages it allows (`ops/developer-site-check.sh`).

## Decisions

Issue #1463 (the page, built from the written description only), #1462 (the scanner) and #1581 (the graph is not committed).

## Known gaps

- The "what changed" view and the open-issue snapshot (`npm run knowledge:map -- --extras`) are not on the page yet.
