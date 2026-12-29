import { AreaChart, type AreaChartProps } from './AreaChart'
import { defineExample } from './example'
import { Text } from './Text'

type Tone = AreaChartProps['tone']

// Made-up days and counts, oldest first
const DAYS = [
  '2027-04-05',
  '2027-04-06',
  '2027-04-07',
  '2027-04-08',
  '2027-04-09',
  '2027-04-10',
  '2027-04-11',
]
const SHARED = [2, 0, 3, 5, 4, 6, 7]

export const Default = defineExample({
  purpose: 'How much happened each day, with the figure written beside it',
  render: () => (
    <div className="max-w-md">
      <Text variant="small">Sample: 27 books shared in a week</Text>
      <AreaChart
        values={SHARED}
        days={DAYS}
        tone="done"
        label="Sample books shared each day: 2, 0, 3, 5, 4, 6, 7"
      />
    </div>
  ),
})

export const Tones = defineExample({
  purpose: 'Done work and open work, each named in words; the two share one scale',
  render: () => {
    // A `Record` over the tones: one added to `AreaChart` fails the type-check until listed
    const tones: Record<Tone, { words: string; values: number[] }> = {
      done: { words: 'Sample tasks done each day', values: [1, 2, 2, 4, 3, 5, 6] },
      open: { words: 'Sample tasks opened each day', values: [3, 4, 2, 3, 2, 2, 1] },
    }
    return (
      <div className="flex max-w-md flex-col gap-4">
        {(Object.keys(tones) as Tone[]).map((tone) => (
          <div key={tone}>
            <Text variant="small">{tones[tone].words}</Text>
            <AreaChart
              values={tones[tone].values}
              days={DAYS}
              tone={tone}
              max={6}
              label={`${tones[tone].words}: ${tones[tone].values.join(', ')}`}
            />
          </div>
        ))}
      </div>
    )
  },
})

export const RunningTotal = defineExample({
  purpose: 'A running total, scaled from its lowest value so its shape shows',
  render: () => (
    <div className="max-w-md">
      <Text variant="small">Sample: books on the shelf, now 127</Text>
      <AreaChart
        values={[100, 102, 105, 110, 114, 120, 127]}
        days={DAYS}
        tone="done"
        fromZero={false}
        label="Sample books on the shelf: 100, 102, 105, 110, 114, 120, 127"
      />
    </div>
  ),
})

export const Quiet = defineExample({
  purpose: 'All zeros draws a flat baseline; a single value draws a dot',
  render: () => (
    <div className="flex max-w-md flex-col gap-4">
      <div>
        <Text variant="small">Sample: nothing shared this week</Text>
        <AreaChart
          values={[0, 0, 0, 0, 0, 0, 0]}
          days={DAYS}
          tone="done"
          label="Sample books shared each day: none"
        />
      </div>
      <div>
        <Text variant="small">Sample: one day so far, with 3</Text>
        <AreaChart values={[3]} days={[DAYS[0]]} tone="open" max={6} label="Sample first day: 3" />
      </div>
    </div>
  ),
})
