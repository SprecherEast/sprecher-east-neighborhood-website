'use client'

import { type ComponentProps, useState } from 'react'

import { defineExample } from './example'
import { LoadMoreFooter } from './LoadMore.client'
import { Text } from './Text'

type Status = ComponentProps<typeof LoadMoreFooter>['status']

// A `Record` over the states: one added to the footer fails the type-check until it has words
const STATUSES: Record<Status, string> = {
  idle: 'More to load',
  loading: 'Loading',
  error: 'The last try did not work',
}

/** A short list with its footer; a press adds the next few, without asking any server */
function Tips({
  id,
  total = 6,
  first = 1,
  start = 'idle',
}: {
  id: string
  total?: number
  first?: number
  start?: Status
}) {
  const [shown, setShown] = useState(Math.min(3, total))
  const [status, setStatus] = useState(start)
  return (
    <div className="w-full">
      <ul id={id} className="flex flex-col items-center gap-1">
        {Array.from({ length: shown }, (_, index) => (
          <li key={index}>
            <Text variant="small">Walking tip {first + index}</Text>
          </li>
        ))}
      </ul>
      <LoadMoreFooter
        className="mt-3"
        noun="tips"
        shownCount={shown}
        firstItemNumber={first}
        total={total}
        hasMore={first + shown - 1 < total}
        status={status}
        autoLoad={false}
        onLoadMore={() => {
          setShown((count) => Math.min(count + 3, total - first + 1))
          setStatus('idle')
        }}
        fallbackHref={`#${id}`}
      />
    </div>
  )
}

export const MoreToLoad = defineExample({
  purpose: 'How many are shown, and a button that loads the next ones below them',
  of: 'LoadMoreFooter',
  render: () => <Tips id="tips-more" />,
})

export const EachStatus = defineExample({
  purpose: 'Ready, loading, and after a failed try, which offers another',
  of: 'LoadMoreFooter',
  render: () => (
    <div className="flex w-full flex-col gap-8">
      {(Object.keys(STATUSES) as Status[]).map((status) => (
        <div key={status}>
          <Text variant="label" as="p" className="mb-2 text-center">
            {STATUSES[status]}
          </Text>
          <Tips id={`tips-${status}`} start={status} />
        </div>
      ))}
    </div>
  ),
})

export const EndOfList = defineExample({
  purpose: 'Everything is shown, so it says so and has no button',
  of: 'LoadMoreFooter',
  render: () => <Tips id="tips-end" total={3} />,
})

export const OpenedPartWay = defineExample({
  purpose: 'A list opened on its second page says which items it shows',
  of: 'LoadMoreFooter',
  render: () => <Tips id="tips-second" first={4} total={9} />,
})
