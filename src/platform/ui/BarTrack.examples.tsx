import { BarTrack } from './BarTrack'
import { defineExample } from './example'
import { Text } from './Text'

/** A sample share of a whole, in words, above its bar */
function Row({ percent, outlined }: { percent: number; outlined?: boolean }) {
  return (
    <div>
      <Text variant="small">Sample: {percent}% of the seed packets are planted</Text>
      <BarTrack
        width={percent}
        radius={5}
        className="h-2.5"
        fillClassName="fill-chart-ramp-1"
        mark={{ 'data-sample-bar': String(percent) }}
        edge={outlined ? { className: 'stroke-chart-ramp-edge', width: 2 } : undefined}
      />
    </div>
  )
}

export const Default = defineExample({
  purpose: 'One bar on its track, with its number written above it',
  settings: {
    percent: { kind: 'choice', options: ['0', '40', '100'], default: '40' },
    outlined: { kind: 'boolean', default: false },
  },
  render: ({ percent, outlined }) => <Row percent={Number(percent)} outlined={outlined} />,
})

export const Widths = defineExample({
  purpose: 'Empty, part way and full',
  render: () => (
    <div className="flex flex-col gap-3">
      {[0, 40, 100].map((percent) => (
        <Row key={percent} percent={percent} />
      ))}
    </div>
  ),
})

export const Reveals = defineExample({
  purpose: 'Grows from the left as it scrolls into view, where the browser and reader allow motion',
  render: () => (
    <div>
      <Text variant="small">Sample: 75% of the beds are watered</Text>
      <BarTrack
        width={75}
        radius={7}
        className="h-3.5"
        fillClassName="fill-chart-ramp-3"
        mark={{ 'data-sample-bar': 'reveal' }}
        reveal="chart-reveal-x"
      />
    </div>
  ),
})
