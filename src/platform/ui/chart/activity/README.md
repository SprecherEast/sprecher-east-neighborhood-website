---
name: 'Activity maps'
type: feature
summary: 'area chart, heat map and period navigation.'
aliases: ['area chart', 'heat map', 'period nav']
relationships: [{ 'type': 'depends-on', 'target': 'src/platform/theme/README.md' }]
---

# Activity maps

How the kit draws the roadmap's activity: the area chart, the heat map and the control that steps through periods. Props, variants and where each is used: [activity maps](../../../../../docs/reference/components/activity-maps.md). The chart note: [Charts and data displays](../README.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- **Roadmap:** `AreaChart`, `HeatMap` and `PeriodNav` draw the plan's activity ([Roadmap](../../../../modules/roadmap/README.md)).

## Behaviors and events

- **`AreaChart`** (#1190) draws how much happened over time as a smooth curve with a soft fill, a faint baseline, three day labels (the last one "Today") and a marker on the latest value, in the done or open tone. Several read side by side share one `max`; a running total starts at its lowest value (`fromZero={false}`) so its shape shows; all zeros is the flat baseline. It has a text `label` listing every value, and the caller always writes the figure beside it. Its test covers the shared scale, the clamp, one and no values, theme tokens only and axe; the gallery shows a count per day, a running total and the open count.
- **`HeatMap`** (#1191) shows how much happened each day as squares, darker for more, in two shapes: `week` is a strip that stretches to the width of its box with a weekday letter over each square, and `calendar` is Monday-to-Sunday rows that fill the width of their box (squares wider than tall, 44 px tall on phones, 40 px from 640 px), each row named by its Monday, with the days still to come dashed. The last day is ringed (`today` names another day, or `null` for none, as in a past month), and a finished period leaves the days after its last one empty with `toCome={false}`. Shades step with each day's share of the darkest value (`max`, shared by maps read side by side); a zero is a faint square, never a hole. A text `label` lists every value for screen readers, and the caller writes the figure beside it. Theme tokens only. With a `selection` (#1204) the days are `Button`s (`HeatCell`) with `aria-pressed`, the map is a named group, the pressed days wear a check mark in a contrasting disc and a ring set off from the square by a gap (#1223), so they read on every shade, even the darkest beside another dark one, and not by colour alone (today's ring is left off), and a day outside `enabled` is a muted, slashed, disabled square named with its reason (such as "not selected above"); the caller holds the chosen days and decides what a press does. Pressable calendar squares are 44 px tall on phones (40 px from 640 px) and as wide as their column; the week strips are 44 px tall on phones (36 px from 1024 px); seven columns and their dates cannot be 44 px wide at 320 px, so the tap area reaches 2 px past each side (above the 24 px minimum of WCAG 2.5.8). An optional `caption` (#1205) sits under the squares with a Less-to-More key made from the same shades as the squares (so the two cannot disagree): in the full text colour, 14 px with 14 px swatches on phones (12 px below 375 px) and 16 px with 18 px swatches from 640 px, with a little more room above (#1233, #1240, #1243), the caption left and the key right, both in the columns of the squares on the calendar (the key row reuses the calendar row's grid, so the caption starts at the first square and the key ends at the last), the calendar inset on the right by half the date column and its gap so the squares sit evenly beside the dates, and the whole key moving under the caption only below about 335 px, where the two can't share a line, and the swatches are hidden from screen readers because `label` lists every value. Its test covers both shapes, the shading, the caption and key, the ring, the dashed days, the selectable mode and axe; the gallery shows it.
- **`PeriodNav`** (#1218) is a title between two icon buttons that step to the period before and the one after it, such as the month a calendar shows. It holds no state: the caller gives the title, what each button is called for screen readers (`previousLabel`, `nextLabel`), what a press does, and which direction cannot go on (`previousDisabled`, `nextDisabled`). The title is announced politely when it changes. Its test covers the labels, the handlers, the disabled states, the announcement and axe; the gallery shows it.
- **`AreaChart`, `HeatMap` and `ShareStrip` are server-rendered** with no client code; `HeatMap` with a `selection` turns its days into buttons (`HeatCell.tsx`, #1204).

## Shared pieces it uses

- `smoothPath.ts` and the chart helpers in [Shared kernel](../../../lib/README.md); `Button` for a selectable day ([buttons and links](../../actions/README.md)).

## Rules and the tests that protect them

- **An area chart never dips below a flat stretch:** the curve is monotone, a series of zeros or a `max` of 0 is the flat baseline, one value is a dot, and it has a text label listing every value (`AreaChart.tsx`, `src/platform/lib/smoothPath.ts`, #1190; `AreaChart.test.tsx`).
- **A heat map says all of its values in text,** marks today with a ring, and a day that is not enabled is a muted, slashed square that cannot be pressed (`HeatMap.tsx`, #1191, #1205; `HeatMap.test.tsx`, `HeatMapPeriod.test.tsx`, `HeatMapKey.test.tsx`). `PeriodNav` keeps a direction that cannot go on focusable (`aria-disabled`) (`PeriodNav.test.tsx`, #1218).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); chart libraries stay under the chart folder's `adapters/` ([charts](../README.md)).

## Decisions

- [0018](../../../../../docs/architecture/decisions/0018-charts-behind-our-own-port.md); the chart note: [Charts and data displays](../README.md).

## Known gaps

- None known.
