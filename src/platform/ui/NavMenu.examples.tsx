import type { ComponentProps } from 'react'

import { defineExample } from './example'
import { NavMenu, type NavMenuItem } from './NavMenu.client'
import { Text } from './Text'

type Layout = NonNullable<ComponentProps<typeof NavMenu>['layout']>

// A `Record` over the layouts: one added to `NavMenu` fails the type-check until it has words
const LAYOUTS: Record<Layout, string> = {
  dropdown: 'As in the header bar:',
  stacked: 'As in the phone menu:',
}

/** A menu's links and, under it, the words each of them goes to */
function Menu({ layout }: { layout: Layout }) {
  const id = layout
  const items: NavMenuItem[] = [
    { href: `#${id}-meet`, label: 'Where we meet', current: true },
    { href: `#${id}-bring`, label: 'What to bring' },
  ]
  return (
    <div className="flex w-full flex-col items-start gap-3">
      <Text variant="label">{LAYOUTS[layout]}</Text>
      <NavMenu label="About the walk" items={items} layout={layout} />
      <Text variant="small" id={`${id}-meet`}>
        Where we meet: the park shelter.
      </Text>
      <Text variant="small" id={`${id}-bring`}>
        What to bring: sturdy shoes and a water bottle.
      </Text>
    </div>
  )
}

export const Dropdown = defineExample({
  purpose: 'A header item that opens its links when pressed; one is marked as the current page',
  render: () => <Menu layout="dropdown" />,
})

export const Stacked = defineExample({
  purpose: 'The same links as a row of the phone menu that opens downward',
  render: () => <Menu layout="stacked" />,
})
