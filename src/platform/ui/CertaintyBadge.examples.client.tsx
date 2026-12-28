'use client'

import { useState } from 'react'

import { CertaintyBadge } from './CertaintyBadge'
import { defineExample } from './example'
import { Text } from './Text'

/** A badge that shows its reason when pressed, and hides it when pressed again. */
function WithReason() {
  const [shown, setShown] = useState(false)
  return (
    <div className="flex flex-col items-start gap-2">
      <CertaintyBadge certainty="estimate" onPress={() => setShown(!shown)} />
      {shown && <Text variant="small">The final figure isn&apos;t published yet.</Text>}
    </div>
  )
}

export const Pressable = defineExample({
  purpose: 'Given `onPress` it is a button that says why, with an info sign',
  render: () => <WithReason />,
})
