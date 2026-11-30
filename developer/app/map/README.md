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
- **Model:** `model.ts` turns the graph into positions, the `contains` tree, the neighbours of each node and the module list; `visibility` decides what is drawn from the folded nodes and the modules switched off.
- **Engine, outside React:** `engine.ts` owns the positions, the camera (`cameraRig.ts`) and the frame loop; it draws only while something moves or changes. `arrange.ts` has the two layouts (the mind map is a pure radial tree, the free layout a fixed-step force that settles and stops), `pointerInput.ts` the mouse, touch and pinch handling, `render.ts` and the `draw*.ts` files the canvas drawing, `minimap.ts` the overview.
- **Panels:** `ControlsPanel`/`LeftPanel` (search, layout, relationship and module switches, view buttons, the two legends), `DetailsPanel` (overview, connections, fields), inside `FloatingPanel`, which drags, resizes, reduces and closes, and is a sheet on a phone.
- **Looks:** `style.ts` gives every node type a shape and a colour, and every relationship layer a colour and a line stripe, both read from the graph's own vocabulary; `palette.ts` reads the colours from the theme's custom properties each time the theme changes.

## Behaviors and events

- Opens with every part shown, every module on, and the structure, notes, code, data and API layers on; the other layers are one switch away (`mapState.ts`).
- Hovering a node shows a tooltip; a click selects it, lights up its connections and opens the details panel; a double-click or double-tap folds or unfolds what is inside; dragging a node moves it with its parts and pins it; right-click unpins (`pointerInput.ts`).
- "Only" on a module (or Shift-click its switch) shows that module alone; selecting a hidden part switches its module on and opens the folds above it (`mapState.ts`).
- T traces the shortest path between the selected part and the next one picked (`path.ts`). The keys are listed once in `shortcuts.ts`, which the help dialog also shows. A focused button, tab, switch or handle keeps Enter, Space and the arrow keys for itself (`keyTarget.ts`); the letter shortcuts work wherever the focus is, except in a text field or a dialog.
- "Open note" and "Open on GitHub" link to the files on the main branch; "Open in editor" appears only after the reader saves their checkout folder, which stays on that device (`links.ts`).
- With reduced motion set, nothing breathes, travels or grows in, and the camera jumps instead of flying.
- The details panel starts reduced to its title bar below 64rem wide, where it and the controls would cover the map; "Pin in place" pins the selected part where it is, and the breadcrumb shows from 80rem. "Open in editor" encodes the saved folder in the link.
- The breathing halo and travelling light run only for four seconds after the last interaction; a still map draws nothing, and the canvas draws at no more than twice the screen's pixel ratio.

## Shared pieces it uses

- The UI kit: `Button`, `Switch`, `SegmentedControl`, `Field`, `Tabs`, `Dialog`, `Badge`, `Text`, `Disclosure`; the theme tokens only (the canvas reads them as custom properties). The panel surface and the legend swatches are the page's own, since the kit has no floating panel.

## Rules and the tests that protect them

- The layout never drifts: it is deterministic, takes a fixed number of cooling steps and then stops, and never throws a node far from where it began, even from a module of hundreds of parts (`arrange.test.ts`).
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
