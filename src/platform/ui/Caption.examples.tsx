import { Caption, type CaptionProps } from './Caption'
import { defineExample } from './example'

// A `Record` over the sizes: one added to `Caption` fails the type-check until listed
const SIZES: Record<NonNullable<CaptionProps['size']>, string> = {
  md: 'A caption on its own line, under a picture or a chart.',
  sm: 'A smaller credit line: Sprecher East volunteers.',
}

export const Default = defineExample({
  purpose: 'Small, quiet text that says what a picture shows and where it came from',
  render: () => <Caption>The walking path in fall. Drawing: Sprecher East volunteers.</Caption>,
})

export const Sizes = defineExample({
  purpose: 'A caption, and the smaller size for a credit line',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((size) => (
        <Caption key={size} size={size}>
          {SIZES[size]}
        </Caption>
      ))}
    </div>
  ),
})

export const FinePrint = defineExample({
  purpose: 'A second, smaller line for a condition or a disclaimer',
  render: () => <Caption finePrint="Not to scale.">A sketch of the path around the pond.</Caption>,
})
