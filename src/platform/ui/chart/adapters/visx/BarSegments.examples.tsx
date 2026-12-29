import type { ComponentProps } from 'react'

import { defineExample } from '@/platform/ui/example'
import { Text } from '@/platform/ui/Text'

import { BarSegment } from './BarSegments'

type Props = ComponentProps<typeof BarSegment>

// The first chart color, as the chart passes it
const COLORS: Props['palette'] = [
  { slot: 1, bg: 'bg-chart-1', fill: 'fill-chart-1', stroke: 'stroke-chart-1' },
]

export const Default = defineExample({
  purpose: "A bar's last part has a rounded end; a part with more after it stays square",
  render: () => (
    <div className="flex max-w-80 flex-col gap-3">
      {[
        { key: 'last', words: 'Last part of a bar: rounded end', roundEnd: true },
        { key: 'middle', words: 'A part with more after it: square end', roundEnd: false },
      ].map(({ key, words, roundEnd }) => (
        <div key={key}>
          <Text variant="small">{words}</Text>
          <svg aria-hidden="true" viewBox="0 0 200 14" className="block w-full">
            <BarSegment
              segment={{ key, x: 0, width: 160, gap: 0, slotIndex: 0, hatch: false, roundEnd }}
              y={0}
              palette={COLORS}
              patternId="no-pattern"
            />
          </svg>
        </div>
      ))}
    </div>
  ),
})
