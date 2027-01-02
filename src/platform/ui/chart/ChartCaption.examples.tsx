import { defineExample } from '@/platform/ui/example'

import { ChartCaption, type ChartCaptionProps } from './ChartCaption'

type Certainty = NonNullable<ChartCaptionProps['certainty']>

export const Default = defineExample({
  purpose: 'Under a drawing: what a mark means, when, the source and how sure we are',
  render: () => (
    <ChartCaption
      notes={['One square is one hour.']}
      asOf="Sample figures, spring"
      sources={[{ label: 'Sample source at example.com', href: 'https://example.com' }]}
      certainty="estimate"
      finePrint="These numbers are made up to show the layout."
    />
  ),
})

export const HowSure = defineExample({
  purpose: 'Each level of certainty, in words with an icon',
  render: () => {
    // A `Record` over the levels: one added fails the type-check until listed
    const levels: Record<Certainty, string> = {
      confirmed: 'A source says so',
      estimate: 'A plan, a range or a forecast',
      unknown: 'Nobody has said yet',
    }
    return (
      <div className="flex flex-col gap-4">
        {(Object.keys(levels) as Certainty[]).map((certainty) => (
          <ChartCaption key={certainty} notes={[levels[certainty]]} certainty={certainty} />
        ))}
      </div>
    )
  },
})
