'use client'

import { useState } from 'react'

import { Disclosure } from './Disclosure'
import { defineExample } from './example'
import { Text } from './Text'

/** Counts each time the box is about to open, which its summary row reports. */
function CountedBox() {
  const [count, setCount] = useState(0)
  return (
    <Disclosure variant="card" summary="Who to ask" onOpening={() => setCount((n) => n + 1)}>
      <Text variant="small">
        Ask a volunteer at the shelter. Times opened here: <strong>{count}</strong>
      </Text>
    </Disclosure>
  )
}

export const ReadyOnOpening = defineExample({
  purpose: 'The summary row tells the box it is about to open, so its words are ready in time',
  render: () => <CountedBox />,
})
