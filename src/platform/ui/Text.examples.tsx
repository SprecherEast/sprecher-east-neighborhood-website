import { defineExample } from './example'
import { Text, type TextProps } from './Text'

type Clamp = NonNullable<TextProps['clamp']>

// `Record`s over the text styles: one added to `Text` fails the type-check until it has words
const STYLES: Record<TextProps['variant'], string> = {
  section: 'Heads a part of the page',
  subsection: 'Heads a group inside it',
  overline: 'Above a heading',
  label: 'Names a list in a sidebar',
  lead: 'A larger line that opens a page.',
  figure: '128',
  small: 'Small body text for details.',
}
const LINES: Record<`${Clamp}`, Clamp> = { '1': 1, '2': 2, '3': 3 }

export const Default = defineExample({
  purpose: 'A heading and the line of small text under it',
  render: () => (
    <div className="flex flex-col gap-1">
      <Text variant="subsection" as="h3">
        Around the neighborhood
      </Text>
      <Text variant="small">Events, news and places to know.</Text>
    </div>
  ),
})

export const Styles = defineExample({
  purpose: "Every text style; a page's main title comes from the page header instead",
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(STYLES) as (keyof typeof STYLES)[]).map((variant) => (
        <Text
          key={variant}
          variant={variant}
          as={variant === 'section' || variant === 'subsection' ? 'h3' : undefined}
        >
          {STYLES[variant]}
        </Text>
      ))}
    </div>
  ),
})

export const LineLimit = defineExample({
  purpose: 'Long text stops after one, two or three lines',
  settings: { lines: { kind: 'choice', options: ['1', '2', '3'], default: '2' } },
  render: ({ lines }) => (
    <div className="max-w-xs">
      <Text variant="small" clamp={LINES[lines]}>
        We meet at the park shelter, hand out gloves and bags, and split into small groups. Each
        group takes one stretch of the path and brings the bags back to the shelter by late morning.
        Kids are welcome with a grown-up.
      </Text>
    </div>
  ),
})
