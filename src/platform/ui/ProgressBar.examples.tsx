import { defineExample } from './example'
import { ProgressBar, type ProgressBarProps } from './ProgressBar'
import { Text } from './Text'

// A `Record` over the sizes: one added to `ProgressBar` fails the type-check until listed
const SIZES: Record<NonNullable<ProgressBarProps['size']>, string> = {
  sm: 'Thin, for a row in a list',
  md: 'Medium, the usual',
}

export const Default = defineExample({
  purpose: 'How far along something is, with the number written beside the bar',
  settings: { done: { kind: 'choice', options: ['0', '3', '8'], default: '3' } },
  render: ({ done }) => (
    <div className="flex flex-col gap-2">
      <Text variant="small">{done} of 8 garden beds planted</Text>
      <ProgressBar value={Number(done)} max={8} label={`Planting: ${done} of 8 beds done`} />
    </div>
  ),
})

export const Sizes = defineExample({
  purpose: 'Two thicknesses',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((size) => (
        <div key={size} className="flex flex-col gap-1">
          <Text variant="small">{SIZES[size]}</Text>
          <ProgressBar size={size} value={5} max={8} label={`${SIZES[size]}: 5 of 8 done`} />
        </div>
      ))}
    </div>
  ),
})

export const NothingToCount = defineExample({
  purpose: 'With nothing to count, the bar stays empty',
  render: () => (
    <div className="flex flex-col gap-2">
      <Text variant="small">No tasks listed yet</Text>
      <ProgressBar value={0} max={0} label="Tasks: none listed yet" />
    </div>
  ),
})
