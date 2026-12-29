import type { ComponentProps } from 'react'

import { defineExample } from '@/platform/ui/example'
import { Text } from '@/platform/ui/Text'

import { BreakdownChart } from './BreakdownChart'

type Model = ComponentProps<typeof BreakdownChart>['model']

// A made-up $10,000 club budget, as the chart works it out from its spec: biggest first
const BUDGET: Model = {
  barScale: 2,
  total: 10000,
  squareCount: 100,
  showSquares: true,
  areas: [
    {
      key: 'events',
      label: 'Events',
      value: 5000,
      share: 50,
      step: 1,
      squares: 50,
      shown: [{ key: 'picnic', label: 'Picnic', value: 3000, share: 30, step: 1 }],
    },
    { key: 'garden', label: 'Garden', value: 3000, share: 30, step: 2, squares: 30, shown: [] },
    { key: 'supplies', label: 'Supplies', value: 2000, share: 20, step: 3, squares: 20, shown: [] },
  ],
  smaller: [
    { key: 'movie', label: 'Movie night', value: 2000, share: 20, step: 1, area: 'Events' },
  ],
}

export const Default = defineExample({
  purpose: 'Ranked bars for a made-up budget, without the squares',
  settings: { compact: { kind: 'boolean', default: false } },
  render: ({ compact }) => (
    <div className="space-y-2">
      <Text variant="small" as="p" id="breakdown-bars-title">
        Sample: a $10,000 club budget
      </Text>
      <BreakdownChart
        model={{
          ...BUDGET,
          showSquares: false,
          areas: BUDGET.areas.map((area) => ({ ...area, shown: [] })),
          smaller: [],
        }}
        squareValue={100}
        titleId="breakdown-bars-title"
        descId="breakdown-bars-title"
        compact={compact}
      />
    </div>
  ),
})

export const WithSquares = defineExample({
  purpose: 'A square for each $100, a key, then bars with pieces under an area or folded away',
  render: () => (
    <div className="space-y-2">
      <Text variant="small" as="p" id="breakdown-squares-title">
        Sample: a $10,000 club budget
      </Text>
      <Text variant="small" as="p" id="breakdown-squares-note">
        Each square is $100.
      </Text>
      <BreakdownChart
        model={BUDGET}
        squareValue={100}
        titleId="breakdown-squares-title"
        descId="breakdown-squares-note"
      />
    </div>
  ),
})
