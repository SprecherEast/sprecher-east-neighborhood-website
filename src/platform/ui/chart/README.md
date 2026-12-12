---
name: 'Charts and data displays'
type: feature
summary: 'charts, breakdown, legends.'
aliases: ['charts', 'legend']
relationships: [{ 'type': 'depends-on', 'target': 'src/platform/theme/README.md' }]
---

# Charts and data displays

How the kit draws a chart and the data displays built the same way: the chart registry and its adapters, breakdowns, the numbers table and legends. The share bill and strip ([Share bill and strip](shares/README.md)) and the roadmap's area chart, heat map and period navigation ([Activity maps](activity/README.md)) have notes of their own. Not in the CMS itself: an editor places a chart block and an agent writes a `<Chart>` tag, and both pass the one gate in [Shared kernel](../../lib/README.md). Props, variants and where each is used: [shared components reference](../../../../docs/reference/components/README.md) (build it with `npm run docs:generate`); the rest of the kit: [UI kit](../README.md).

## How the pieces link

- **Registry and adapters:** `Chart` checks the spec, asks `chartRegistry.ts` for an adapter and draws the key, caption and numbers table around it. The first adapter that supports the kind draws it (`breakdown`; `css` for units; `visx` for bar and stacked); the `text` adapter supports every kind and is last. Chart libraries (`@visx/*`) are allowed only under `adapters/` (`CHART_LIBRARIES` in `eslint.boundaries.config.mjs`; decision 0018).
- **Colours** follow the parts' order, `chart-1` to `chart-6`, from the [Theme](../../theme/README.md)'s chart tokens; `palette: 'warm'` draws orange and gray by marking the root `data-chart-palette`; a seventh part throws, and the spec refuses it first (`chartPalette.ts`, `src/platform/lib/chart/spec.ts`). `LegendSlot` and `SWATCH_COLOUR` in `Legend.tsx` are fixed at six. Limits are `CHART_LIMITS` (`src/platform/lib/chart/spec.ts`): six `parts` for a grid or stacked chart, one colour each, but up to seven `areas` for a `breakdown`, one step of its seven-step ramp each.
- **Numbers and arithmetic** come from [Shared kernel](../../lib/README.md) (`chart/breakdown.ts`, `scale.ts`, `table.ts`); this folder only draws them.

## Behaviors and events

- **`ChartZoom`** moves the same server-rendered chart into a full-screen `Dialog` through the shared `Zoom` and is the chart's only client code; with scripting off the Enlarge button is hidden (`ChartZoom.client.tsx`).
- **`ScaledBreakdown`** redraws a breakdown in the browser with every amount multiplied by a factor, from the same drawing code as `Chart`; it takes a spec the server already checked and never parses it, so no chart library or spec rules (zod) reach the browser (`ScaledBreakdown.tsx`, #1020).

## Shared pieces it uses

- `Zoom`, `Dialog`, `Card`, `Text` from the [UI kit](../README.md); the theme's chart tokens; `lib/chart/*` and `lib/smoothPath.ts` from [Shared kernel](../../lib/README.md).

## Rules and the tests that protect them

- **Every chart carries its numbers as a real table** under "Show the numbers" (closed by default, or for screen readers only with `numbers="screen-reader"`, as in a fact tab); a chart may leave its title and takeaway to screen readers and draws no caption when it has nothing to say (`ChartDataTable.tsx`, `ChartCaption.tsx`, #980, #1144; `ChartDataTable.test.tsx`).
- **An adapter passes one contract:** no `style`, no colour literals, real text, axe clean (`chartAdapter.contract.tsx`; `chartAdapter.contract.test.tsx`, `chartRegistry.test.ts`, `chartLibraries.lint.test.ts`). The browser never gets a library or the spec rules through the zoom (`ChartZoom.imports.test.ts`).
- **A breakdown is drawn at full width:** a grid of squares each worth a fixed dollar amount (whole squares by largest remainder; `hideSquares` leaves the grid out), ranked bars with the main pieces nested under their area, the rest under "See the smaller pieces", colour following size (`chart-ramp-1` to `-7`). Bar length is share times one shared scale, so a dollar is the same length in every breakdown (`adapters/breakdown/`, #866, #943; `adapters/breakdown/breakdownAdapter.test.tsx`, `chartPalette.test.ts`).
- **The bar and stacked chart draws bars and text at the breakdown chart's sizes:** a bar is 14px thick (`h-3.5`, the breakdown's main bars) and every word, name, total, value and note, is the kit's small text (14px), defined once in `chartSizes.ts` and pinned to the classes they come from. It draws at 1:1 (320 units for 20rem) and its width is capped at that thumbnail width stacked or beside the text (`--chart-stack-width` is `--chart-small-width`), so a unit is a pixel on every screen from 352px up; below that it shrinks with the screen, and the old 16px minimum (#1206, #1211) is gone by the owner's decision (#1503). Bars share one scale shown as short ticks (`chartSizes.ts`, `adapters/visx/barLayout.ts`; `chartSizes.test.ts`, `adapters/visx/barLayout.test.ts`, `adapters/visx/visxAdapter.test.tsx`, `adapters/breakdown/BreakdownChart.test.tsx`).
- **A legend's columns** are `auto`, `one` or `fit` (by its own width) (`Legend.tsx`, #1333; `Legend.test.tsx`, `chartLegends.test.ts`).

## Boundaries

- Chart libraries are imported only under `adapters/`; this folder imports no business area (0008).

## Decisions

[0018](../../../../docs/architecture/decisions/0018-charts-behind-our-own-port.md); the design reference is `docs/ui/reference/breakdown-chart-preview.html`.

## Known gaps

None known.
