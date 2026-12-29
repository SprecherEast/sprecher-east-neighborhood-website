import { defineExample } from './example'
import { NavMenu, type NavMenuItem } from './NavMenu.client'
import { Text } from './Text'

/** A menu's links and, under it, the words each of them goes to */
function Menu({ id, layout }: { id: string; layout?: 'dropdown' | 'stacked' }) {
  const items: NavMenuItem[] = [
    { href: `#${id}-meet`, label: 'Where we meet', current: true },
    { href: `#${id}-bring`, label: 'What to bring' },
  ]
  return (
    <div className="flex w-full flex-col items-start gap-3">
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
  render: () => <Menu id="dropdown" />,
})

export const Stacked = defineExample({
  purpose: 'The same links as a row of the phone menu that opens downward',
  render: () => <Menu id="stacked" layout="stacked" />,
})
