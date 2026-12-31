import { LinkButton } from './CMSLink'
import { defineExample, EXAMPLE_ROW } from './example'

type Appearance = Parameters<typeof LinkButton>[0]['link']['appearance']

// A `Record` over the looks an editor can choose: a new one fails the type-check until listed
const APPEARANCES: Record<Appearance, string> = {
  default: 'See the calendar',
  outline: 'Read the plan',
  accent: 'Give feedback',
}

export const Default = defineExample({
  purpose: "A link an editor made in the CMS, drawn as the site's main button",
  render: () => (
    <LinkButton
      link={{ href: '#default', label: 'See the calendar', external: false, appearance: 'default' }}
    />
  ),
})

export const Appearances = defineExample({
  purpose: 'The three looks an editor can choose for a link',
  render: () => (
    <div className={EXAMPLE_ROW}>
      {(Object.keys(APPEARANCES) as Appearance[]).map((appearance) => (
        <LinkButton
          key={appearance}
          link={{
            href: '#appearances',
            label: APPEARANCES[appearance],
            external: false,
            appearance,
          }}
        />
      ))}
    </div>
  ),
})
