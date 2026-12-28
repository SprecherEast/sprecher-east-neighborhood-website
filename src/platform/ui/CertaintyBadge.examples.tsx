import { CertaintyBadge } from './CertaintyBadge'
import { defineExample, EXAMPLE_ROW } from './example'

type Certainty = Parameters<typeof CertaintyBadge>[0]['certainty']

// A `Record` over the certainties, in the order shown: a new one fails the type-check until listed
const CERTAINTIES: Record<Certainty, Certainty> = {
  confirmed: 'confirmed',
  estimate: 'estimate',
  unknown: 'unknown',
}

export const Default = defineExample({
  purpose: 'How sure we are about a fact, in words and an icon',
  settings: {
    certainty: {
      kind: 'choice',
      options: ['confirmed', 'estimate', 'unknown'],
      default: 'estimate',
    },
  },
  render: ({ certainty }) => <CertaintyBadge certainty={certainty} />,
})

export const AllStates = defineExample({
  purpose: 'A source says so, a plan or forecast, or nobody has said yet',
  render: () => (
    <div className={EXAMPLE_ROW}>
      {Object.values(CERTAINTIES).map((certainty) => (
        <CertaintyBadge key={certainty} certainty={certainty} />
      ))}
    </div>
  ),
})

export const OwnWords = defineExample({
  purpose: 'Words of its own, such as a note stored for a year; the look stays',
  render: () => <CertaintyBadge certainty="estimate" label="Estimate for 2027" />,
})
