'use client'

import { useState } from 'react'

import { Alert } from './Alert'
import { Button } from './Button'
import { defineExample } from './example'

/** A message that answers a press, which is when it should be announced. */
function Answer({ tone }: { tone: 'success' | 'error' }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="secondary" onClick={() => setShown(true)}>
        Show the answer
      </Button>
      {shown && (
        <Alert tone={tone}>
          {tone === 'error' ? "That didn't go through. Please try again." : 'Saved. Thanks.'}
        </Alert>
      )}
    </div>
  )
}

export const Announced = defineExample({
  purpose: 'Answers what you did and is read out; an error interrupts',
  settings: { tone: { kind: 'choice', options: ['success', 'error'], default: 'success' } },
  render: ({ tone }) => <Answer key={tone} tone={tone} />,
})
