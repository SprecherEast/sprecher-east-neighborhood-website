import type { ComponentProps } from 'react'

import { defineExample } from '@/platform/ui/example'

import { ChartDataTable } from './ChartDataTable'

type Table = ComponentProps<typeof ChartDataTable>['table']

const HOURS: Table = {
  caption: 'Sample: garden hours by task: Count',
  rowHeaders: 1,
  head: ['Item', 'Count'],
  rows: [
    ['Planting', '12'],
    ['Weeding', '8'],
    ['Watering', '4'],
  ],
}

export const Default = defineExample({
  purpose: "A chart's numbers as a real table, each row named by its first cell",
  settings: { focusable: { kind: 'boolean', default: true } },
  render: ({ focusable }) => <ChartDataTable table={HOURS} focusable={focusable} />,
})

export const Stacked = defineExample({
  purpose: 'A column for each part, then the total and a note; a wide table scrolls sideways',
  render: () => (
    <ChartDataTable
      table={{
        caption: 'Sample: garden hours by month: Count',
        rowHeaders: 1,
        head: ['Item', 'Done', 'Planned', 'Total', 'Note'],
        rows: [
          ['April', '12', '8', '20', 'Most of April is done'],
          ['May', '6', '10', '16', 'Most of May is ahead'],
        ],
      }}
    />
  ),
})
