'use client'

import { useState } from 'react'

import { Button } from './Button'
import { defineExample } from './example'
import { ShareBill } from './ShareBill'

/** A made-up fund whose amounts a press doubles or halves; the shares stay the same */
function Fund() {
  const [presses, setPresses] = useState(0)
  const factor = presses % 2 === 0 ? 1 : 2
  return (
    <div className="flex max-w-sm flex-col items-start gap-3">
      <Button variant="secondary" size="sm" onClick={() => setPresses(presses + 1)}>
        {factor === 1 ? 'Double the sample fund' : 'Halve the sample fund'}
      </Button>
      <ShareBill
        title="Sample garden fund"
        label="Parts of the sample garden fund"
        slices={[
          {
            key: 'soil',
            name: 'Soil',
            amount: `$${60 * factor}`,
            percent: 60,
            share: 60,
            tone: 'rust',
          },
          {
            key: 'seeds',
            name: 'Seeds',
            amount: `$${40 * factor}`,
            percent: 40,
            share: 40,
            tone: 'mint',
          },
        ]}
        total={{ label: 'Total', amount: `$${100 * factor}` }}
        pulseKey={presses}
        className="w-full"
      />
    </div>
  )
}

export const ChangingTotal = defineExample({
  purpose: 'When the amounts change, the total flashes once, unless motion is reduced',
  render: () => <Fund />,
})
