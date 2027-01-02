import type { ComponentProps } from 'react'

import { defineExample } from '@/platform/ui/example'
import { Text } from '@/platform/ui/Text'

import { Amount } from './Amount'

type Piece = ComponentProps<typeof Amount>['piece']

const SNACKS: Piece = { key: 'snacks', label: 'Snacks', value: 1250, share: 25, step: 1 }

export const Default = defineExample({
  purpose: 'A dollar amount: whole dollars under a million, short from a million up',
  render: () => (
    <div className="flex flex-col gap-1">
      <Text variant="small">
        Sample, under a million: <Amount piece={SNACKS} />
      </Text>
      <Text variant="small">
        Sample, over a million: <Amount piece={{ ...SNACKS, value: 2_500_000 }} />
      </Text>
    </div>
  ),
})

export const Counting = defineExample({
  purpose: 'While its bar fills: the amount so far, in the room the final one will take',
  render: () => (
    <Text variant="small">
      Sample, counting up to $1,250: <Amount piece={{ ...SNACKS, counted: 480 }} />
    </Text>
  ),
})
