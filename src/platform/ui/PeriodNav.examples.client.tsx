'use client'

import { useState } from 'react'

import { defineExample } from './example'
import { PeriodNav } from './PeriodNav'

const MONTHS = ['January', 'February', 'March']

/** Holds which month is shown; the component itself holds nothing */
function Months({ start }: { start: number }) {
  const [shown, setShown] = useState(start)
  return (
    <PeriodNav
      className="mx-auto w-full max-w-xs"
      title={MONTHS[shown]}
      previousLabel="Earlier month"
      nextLabel="Later month"
      onPrevious={() => setShown(shown - 1)}
      onNext={() => setShown(shown + 1)}
      previousDisabled={shown === 0}
      nextDisabled={shown === MONTHS.length - 1}
    />
  )
}

export const StepThroughMonths = defineExample({
  purpose: 'A title with a button on each side; the earlier one stops at the first month',
  render: () => <Months start={0} />,
})

export const AtTheLastMonth = defineExample({
  purpose: 'At the last month the later button is dimmed but still takes keyboard focus',
  render: () => <Months start={2} />,
})
