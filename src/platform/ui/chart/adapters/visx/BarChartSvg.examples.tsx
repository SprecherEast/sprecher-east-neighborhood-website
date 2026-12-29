import type { ComponentProps } from 'react'

import { defineExample } from '@/platform/ui/example'
import { Text } from '@/platform/ui/Text'

import { BarChartSvg } from './BarChartSvg'

type Props = ComponentProps<typeof BarChartSvg>

// The first two chart colors, as the chart passes them
const COLORS: Props['palette'] = [
  { slot: 1, bg: 'bg-chart-1', fill: 'fill-chart-1', stroke: 'stroke-chart-1' },
  { slot: 2, bg: 'bg-chart-2', fill: 'fill-chart-2', stroke: 'stroke-chart-2' },
]

/** One part of a row: `slotIndex` is its color, and the second part is striped */
const part = (key: string, value: number, slotIndex: number) => ({
  key,
  value,
  slotIndex,
  hatch: slotIndex === 1,
  valueText: String(value),
})

export const Default = defineExample({
  purpose: 'One bar for each row, on one scale, with its name and number as text',
  render: () => (
    <div className="max-w-80">
      <Text variant="small" as="p" id="bars-plain-title">
        Sample: garden hours by task
      </Text>
      <Text variant="small" as="p" id="bars-plain-note">
        Planting 12, weeding 8.
      </Text>
      <BarChartSvg
        titleId="bars-plain-title"
        descId="bars-plain-note"
        palette={COLORS}
        model={{
          unit: 'count',
          scaleMax: 12,
          rows: [
            {
              label: 'Planting',
              total: 12,
              totalText: '12',
              note: null,
              segments: [part('planting', 12, 0)],
            },
            {
              label: 'Weeding',
              total: 8,
              totalText: '8',
              note: null,
              segments: [part('weeding', 8, 0)],
            },
          ],
        }}
      />
    </div>
  ),
})

export const Stacked = defineExample({
  purpose: 'Two parts to a row: solid for done, striped for planned, each with its number',
  render: () => (
    <div className="max-w-80">
      <Text variant="small" as="p" id="bars-stacked-title">
        Sample: garden hours by month
      </Text>
      <Text variant="small" as="p" id="bars-stacked-note">
        Solid is done, striped is planned.
      </Text>
      <BarChartSvg
        titleId="bars-stacked-title"
        descId="bars-stacked-note"
        palette={COLORS}
        model={{
          unit: 'count',
          scaleMax: 20,
          rows: [
            {
              label: 'April',
              total: 20,
              totalText: '20',
              note: null,
              segments: [part('done', 12, 0), part('planned', 8, 1)],
            },
            {
              label: 'May',
              total: 16,
              totalText: '16',
              note: null,
              segments: [part('done', 6, 0), part('planned', 10, 1)],
            },
          ],
        }}
      />
    </div>
  ),
})
