import { defineExample } from './example'
import { MetaBar, type MetaBarAlign, type MetaBarItem } from './MetaBar'

// A `Record` over the two alignments: one added to `MetaBar` fails the type-check until listed
const ITEMS: Record<MetaBarAlign, MetaBarItem[]> = {
  start: [
    { label: 'Date', value: 'Saturday' },
    { label: 'Time', value: '9 to 11 am' },
    { label: 'Place', value: 'Park shelter' },
  ],
  end: [
    { label: 'By', value: 'Sprecher East' },
    { label: 'Season', value: 'Fall' },
  ],
}

export const Default = defineExample({
  purpose: "A post's facts: smaller type on one row, ending at the right edge",
  render: () => <MetaBar align="end" items={ITEMS.end} />,
})

export const Alignment = defineExample({
  purpose: 'At the start for an event, two columns on a phone; at the end for a post',
  settings: { align: { kind: 'choice', options: ['start', 'end'], default: 'start' } },
  render: ({ align }) => <MetaBar align={align} items={ITEMS[align]} />,
})

export const LongPlace = defineExample({
  purpose: 'A long value is cut with three dots, and what follows it stays whole',
  render: () => (
    <div className="max-w-md">
      <MetaBar
        items={[
          { label: 'Date', value: 'Saturday' },
          {
            label: 'Place',
            value: 'The picnic shelter beside the playground, at the far end of the walking path',
            title: 'The picnic shelter beside the playground, at the far end of the walking path',
            suffix: ' (outdoors)',
          },
        ]}
      />
    </div>
  ),
})
