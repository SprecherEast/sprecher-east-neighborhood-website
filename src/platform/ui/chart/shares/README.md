---
name: 'Share bill and strip'
type: feature
summary: 'the bill receipt, share strip and bar track.'
aliases: ['share bill', 'share strip', 'bar track']
relationships: [{ 'type': 'depends-on', 'target': 'src/platform/theme/README.md' }]
---

# Share bill and strip

How the kit draws one whole as shares: the bill like a receipt, the slim strip and the bar they share. Props, variants and where each is used: [shares](../../../../../docs/reference/components/shares.md) and [whole bill](../../../../../docs/reference/components/whole-bill.md). The chart note: [Charts and data displays](../README.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- **Tax picture:** `ShareBill`, `ShareStrip` and `ScaledBreakdown` draw the bill a typed home value produces; the shares are worked out in `src/platform/lib/billShare.ts`, and a bill's slice colours (`shareTones.ts`) are steps of the breakdown chart's ramp.

## Behaviors and events

- **`BarTrack`** (#1196) is one bar on a muted, rounded track, as wide as its share (a percent), with its height set by the caller and a `data-*` mark to find it by; it can animate its fill (`reveal`) or outline it (`edge`). `ShareBill`'s rows and the breakdown chart's rows both draw their bars with it, so there is one copy of the markup. Its test covers the width, the mark and axe; the gallery shows it.
- **`ShareStrip`** (#1266) is a whole as one slim row (7px high, rounded) of segments, each as wide as its percent and in its share tone (`shareTones.ts`), so it matches the bill's bars. It carries no numbers: one `role="img"` label names every part and its percent, and it draws nothing when no part has a share. A content column shows it under its opening heading. Its test covers the widths, the label and axe; the gallery shows it.
- **`ShareBill`** (#1111, #1118, #1196) draws one whole as a bill like a receipt: its title on top with no amount, then one row for every slice, in the order given: the name, the percent and the dollars flush right (the percents in one column, the dollars in their own column that grows to the widest amount, a clear gap between the two, the total's amount under the rows' amounts, #1163, #1184), and under them the slice's own bar in its tone, one step of the breakdown chart's colors (#1263), drawn like the City breakdown's rows. The bars share one scale, the largest slice's, so every bar's length is in proportion to the others; every row is built the same way (no colour square, no fill, no rule of its own), so the rows and bars sit level and no slice is told by its colour alone. The total is the last line (bold, under a stronger rule), so a block holding it never changes height when the amounts do. The total flashes the accent once each time `pulseKey` changes, unless motion is reduced. A `nested` row can sit directly under one slice's row for an open-and-close row about that slice: set in from the left with a line in its slice's colour down its side, and its amounts set in from the right (`NESTED_AMOUNTS_INSET`), so they end before the bodies' amounts and are not read as parts of the sum (#1163, #1196). Its test covers the order, the rows, the bars' scale, the nested row, the flash and axe; the gallery shows it wide and narrow. It replaces the pie and the segmented bar the whole-bill tab used to draw (both removed).
- **`ShareBill`'s total flashes the accent** once each time `pulseKey` changes (`TOTAL_PULSE_MS`, `ShareBill.tsx`, #1351).

## Shared pieces it uses

- `billShare.ts` and the chart helpers in [Shared kernel](../../../lib/README.md); the breakdown chart's colours ([charts](../README.md)).

## Rules and the tests that protect them

- **A bill's rows line up:** one grid of name, percent and dollars shared by the rows and the total, the dollar column wide enough for the widest amount, bars on the largest slice's scale (`ShareBill.tsx`, #1163, #1196; `ShareBill.test.tsx`); a strip is one `role="img"` label naming every part and drawing nothing when no part has a share (`ShareStrip.tsx`, #1266; `ShareStrip.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); chart libraries stay under the chart folder's `adapters/` ([charts](../README.md)).

## Decisions

- [0018](../../../../../docs/architecture/decisions/0018-charts-behind-our-own-port.md); the chart note: [Charts and data displays](../README.md).

## Known gaps

- None known.
