---
name: 'System map'
type: feature
summary: 'the scanner graph and the one-file map page built from it.'
aliases: ['knowledge map', 'system map page']
relationships: []
---

# System map

The scanner that reads every note, the generated reference, skills, rules and workflows into one graph, and the self-contained page that draws it (#1462, #1463). Read next: [the tooling notes](../../docs/project/tooling.md) for how the scan runs in CI, and [`ops/developer-site.md`](../../ops/developer-site.md) for how the page is published.

## How the pieces link

- **Where the map is:** on the developer site at `/map/` (dev.sprechereast.com, built from `main`), and in every pull request preview at `/system-map/index.html`. Locally the build writes it under the developer app's `public/` folder.
- **How to rebuild it:** `npm run knowledge:page` scans, then writes the page; `-- --out <file>` writes it elsewhere and `-- --no-scan` reuses the graph already on disk. The graph and the change history are build output and never committed (`build-page.mjs`).
- **Data flow:** `npm run knowledge:map` writes the graph; `page/readGraph.mjs` turns it into the page's nodes and edges; `page/template.html` is the engine and the markup, with the data embedded (`page/style.mjs` holds the look of each node and link kind).

## Behaviors and events

- **The page makes no network request when opened:** data, styles and script are in the one file (`build-page.test.mjs`).
- **Switches:** one per module and one per link kind the scanner finds; the page opens on the structure layer only (`page.dom.test.mjs`).
- **History and open issues** come from the git history (`KNOWLEDGE_MAP_GIT_DIR` when the build has no `.git`) and a dated snapshot of open issues; a build without either says so on the page.

## Shared pieces it uses

- The theme's storage key from `src/platform/theme/theme.ts`, so the page follows the visitor's chosen theme; the optional-build library `ops/optional-build-lib.sh` for the preview build.

## Rules and the tests that protect them

- Every edge must point at a node in the graph, or the build fails (`page/readGraph.test.mjs`).
- Text and controls keep their contrast in both themes (`page/contrast.test.mjs`), and axe finds nothing (`page.dom.test.mjs`).

## Boundaries

- Reads the scanner's output only; imports nothing from `src/` except the theme's storage key.

## Decisions

- The page starts from the owner's working sample, copied and adapted, not rebuilt (#1463).

## Known gaps

- The open-issue snapshot is empty in builds without a token.
