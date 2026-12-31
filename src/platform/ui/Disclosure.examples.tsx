import { Card } from './Card'
import { Disclosure, type DisclosureProps } from './Disclosure'
import { defineExample } from './example'
import { Link } from './Link'
import { Text } from './Text'

// A `Record` over the looks: one added to `Disclosure` fails the type-check until it has words
const LOOKS: Record<DisclosureProps['variant'], string> = {
  card: 'A question in its own card',
  row: 'A row with no box of its own',
  listRow: 'A row inside a list',
  bar: 'A full-width bar, as under the site header',
  link: 'A bare link-colored row',
  nav: 'A row of the phone menu',
}

export const Default = defineExample({
  purpose: 'A question that opens to its answer; it works without scripting too',
  render: () => (
    <Disclosure variant="card" summary="What should I bring?">
      <Text variant="small">Sturdy shoes, a water bottle and a hat.</Text>
    </Disclosure>
  ),
})

export const StartsOpen = defineExample({
  purpose: 'Open from the start; the reader can still close it',
  render: () => (
    <Disclosure variant="card" summary="Can kids come?" defaultOpen>
      <Text variant="small">Yes, with a grown-up.</Text>
    </Disclosure>
  ),
})

export const Looks = defineExample({
  purpose: 'Every look, each made for one place on the site',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(LOOKS) as (keyof typeof LOOKS)[]).map((variant) => (
        <Disclosure key={variant} variant={variant} summary={LOOKS[variant]}>
          <Text variant="small">Words that show when it is open.</Text>
        </Disclosure>
      ))}
    </div>
  ),
})

export const RowsInOneCard = defineExample({
  purpose: 'Short rows that share one card, split by lines',
  render: () => (
    <Card padding="none" className="divide-y divide-border">
      <Disclosure variant="row" summary="Where do we meet?">
        <Text variant="small">At the park shelter.</Text>
      </Disclosure>
      <Disclosure variant="row" summary="What if it rains?">
        <Text variant="small">Light rain is fine. In a storm, we pick another day.</Text>
      </Disclosure>
    </Card>
  ),
})

export const MenuRow = defineExample({
  purpose: 'A menu row that opens to the links under it',
  render: () => (
    <div className="flex flex-col gap-3">
      <Disclosure variant="nav" summary="About the cleanup">
        <div className="flex flex-col">
          <Link variant="nav" href="#menu-meet">
            Where we meet
          </Link>
          <Link variant="nav" href="#menu-bring">
            What to bring
          </Link>
        </div>
      </Disclosure>
      <Text variant="small" id="menu-meet">
        Where we meet: the park shelter.
      </Text>
      <Text variant="small" id="menu-bring">
        What to bring: sturdy shoes and a water bottle.
      </Text>
    </div>
  ),
})
