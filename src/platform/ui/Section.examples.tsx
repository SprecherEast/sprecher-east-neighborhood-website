import { defineExample } from './example'
import { Section, type SectionPlacement, type SectionProps } from './Section'
import { Text } from './Text'

// A `Record` over each choice: one added to `Section` fails the type-check until it has words
const TONES: Record<NonNullable<SectionProps['tone']>, string> = {
  plain: 'Plain: the page’s own background',
  surface: 'Surface: a band set apart from the page',
  brand: 'Brand: the call-to-action band',
}
const SPACINGS: Record<NonNullable<SectionProps['spacing']>, string> = {
  none: 'No space above or below',
  sm: 'A little space, as between page blocks',
  md: 'Medium space',
  lg: 'Large space, the usual band',
  center: 'A short page, set in the middle of the screen',
}
const WIDTHS: Record<NonNullable<SectionProps['width']>, string> = {
  page: 'Page: as wide as the site',
  prose: 'Prose: a comfortable reading width',
  narrow: 'Narrow: a single form or message',
}
const PLACEMENTS: Record<SectionPlacement, string> = {
  section: 'Section: a band with its own side margins and space',
  inline: 'Inline: inside a layout that already has the space',
}

export const Tones = defineExample({
  purpose: 'The background of the band',
  render: () => (
    <div className="w-full">
      {(Object.keys(TONES) as (keyof typeof TONES)[]).map((tone) => (
        <Section key={tone} tone={tone} spacing="none">
          {/* A plain paragraph takes the band's own text color, which is light on the brand band */}
          <p className="py-3 text-sm font-semibold">{TONES[tone]}</p>
        </Section>
      ))}
    </div>
  ),
})

export const Spacing = defineExample({
  purpose: 'The space above and below what the band holds',
  settings: {
    spacing: { kind: 'choice', options: ['none', 'sm', 'md', 'lg', 'center'], default: 'md' },
  },
  render: ({ spacing }) => (
    <Section tone="surface" spacing={spacing} className="w-full">
      <Text variant="label" as="p" className="border-y border-dashed border-border">
        {SPACINGS[spacing]}
      </Text>
    </Section>
  ),
})

export const Widths = defineExample({
  purpose: 'How wide the content may run; the dashed box shows it',
  render: () => (
    <div className="w-full">
      {(Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).map((width) => (
        <Section key={width} width={width} spacing="sm">
          <div className="rounded-md border border-dashed border-border p-3">
            <Text variant="small">{WIDTHS[width]}</Text>
          </div>
        </Section>
      ))}
    </div>
  ),
})

export const Placements = defineExample({
  purpose: 'A band of the page, or a part of a layout that already owns the space around it',
  render: () => (
    <div className="flex w-full flex-col gap-3">
      {(Object.keys(PLACEMENTS) as SectionPlacement[]).map((placement) => (
        <Section key={placement} placement={placement} tone="surface" spacing="sm">
          <Text variant="small">{PLACEMENTS[placement]}</Text>
        </Section>
      ))}
    </div>
  ),
})
