'use client'

import { useState, type ComponentProps } from 'react'

import { Button } from '@/platform/ui/Button'
import { defineExample } from '@/platform/ui/example'

import { ScaledBreakdown } from './ScaledBreakdown'

type Props = ComponentProps<typeof ScaledBreakdown>
type Title = NonNullable<Props['title']>

const SHARED_COSTS: Props['spec'] = {
  kind: 'breakdown',
  title: 'Sample: shared garden costs',
  summary: 'Made-up figures.',
  unit: 'usd',
  hideSquares: true,
  asOf: 'Sample figures, spring',
  certainty: 'estimate',
  sources: [{ label: 'Sample source at example.com', href: 'https://example.com' }],
  areas: [
    { key: 'soil', label: 'Soil', value: 30 },
    { key: 'seeds', label: 'Seeds', value: 20 },
    { key: 'water', label: 'Water', value: 10 },
  ],
}

export const Default = defineExample({
  purpose: 'Every amount is multiplied by a factor in the browser; the percents stay the same',
  settings: { factor: { kind: 'choice', options: ['1', '2', '3'], default: '1' } },
  render: ({ factor }) => (
    <ScaledBreakdown spec={SHARED_COSTS} factor={Number(factor)} title="screen-reader" hideSource />
  ),
})

function Refill() {
  const [fillKey, setFillKey] = useState(0)
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="secondary" size="sm" onClick={() => setFillKey((key) => key + 1)}>
        Fill the bars again
      </Button>
      <div className="w-full">
        <ScaledBreakdown spec={SHARED_COSTS} factor={1} fillKey={fillKey} compact />
      </div>
    </div>
  )
}

export const FillsAgain = defineExample({
  purpose: 'Thinner bars that grow again on each press, unless motion is reduced',
  render: () => <Refill />,
})

export const TitleAndSource = defineExample({
  purpose: 'The title and the source show, unless the page already shows them elsewhere',
  settings: {
    title: { kind: 'choice', options: ['visible', 'screen-reader'], default: 'visible' },
    hideSource: { kind: 'boolean', default: false },
  },
  render: ({ title, hideSource }) => {
    const titles: Record<Title, Title> = { visible: 'visible', 'screen-reader': 'screen-reader' }
    return (
      <ScaledBreakdown
        spec={SHARED_COSTS}
        factor={1}
        title={titles[title]}
        hideSource={hideSource}
      />
    )
  },
})
