'use client'

import type { ReactElement } from 'react'

import { Button } from '@/platform/ui/Button'
import { defineExample } from '@/platform/ui/example'
import { Link } from '@/platform/ui/Link'
import { Text } from '@/platform/ui/Text'

import { PopoverMenu, PopoverMenuItem, type PopoverMenuProps } from './PopoverMenu.client'

// A `Record` over where the panel lines up: one added to `PopoverMenu` fails the type-check
const ALIGNMENTS: Record<NonNullable<PopoverMenuProps['align']>, string> = {
  start: 'Lined up at the start',
  center: 'Centered',
  end: 'Lined up at the end',
}

/** A button that opens two links, and under it the words each link goes to */
function Menu({
  id,
  meet,
  bring,
  label = 'Walk details',
  ...look
}: {
  id: string
  meet: ReactElement
  bring: ReactElement
  label?: string
  surface?: PopoverMenuProps['surface']
  align?: PopoverMenuProps['align']
}) {
  return (
    <div className="flex w-full flex-col items-center gap-3 text-center">
      <PopoverMenu {...look} label={label} trigger={<Button variant="secondary">{label}</Button>}>
        <PopoverMenuItem>{meet}</PopoverMenuItem>
        <PopoverMenuItem>{bring}</PopoverMenuItem>
      </PopoverMenu>
      <Text variant="small" id={`${id}-meet`}>
        Where we meet: the park shelter.
      </Text>
      <Text variant="small" id={`${id}-bring`}>
        What to bring: sturdy shoes and a water bottle.
      </Text>
    </div>
  )
}

export const MenuPanel = defineExample({
  purpose: 'A button that opens a short list of links; picking one closes the list',
  of: 'PopoverMenu',
  render: () => (
    <Menu
      id="popover"
      meet={
        <Link variant="nav" href="#popover-meet">
          Where we meet
        </Link>
      }
      bring={
        <Link variant="nav" href="#popover-bring">
          What to bring
        </Link>
      }
    />
  ),
})

export const Rows = defineExample({
  purpose: 'Each row holds one link or button; pressing it closes the list',
  of: 'PopoverMenuItem',
  render: () => (
    <Menu
      id="popover-row"
      label="Open the rows"
      meet={
        <Link variant="nav" href="#popover-row-meet">
          Where we meet
        </Link>
      }
      bring={
        <Link variant="nav" href="#popover-row-bring">
          What to bring
        </Link>
      }
    />
  ),
})

export const GlassSurface = defineExample({
  purpose: 'The see-through panel used by floating tools, set further from its button',
  of: 'PopoverMenu',
  render: () => (
    <Menu
      id="popover-glass"
      surface="glass"
      meet={
        <Link variant="nav" href="#popover-glass-meet">
          Where we meet
        </Link>
      }
      bring={
        <Link variant="nav" href="#popover-glass-bring">
          What to bring
        </Link>
      }
    />
  ),
})

export const Alignment = defineExample({
  purpose: 'Which edge of the button the panel lines up with',
  of: 'PopoverMenu',
  settings: {
    align: { kind: 'choice', options: ['start', 'center', 'end'], default: 'center' },
  },
  render: ({ align }) => (
    <Menu
      id="popover-align"
      key={align}
      align={align}
      label={ALIGNMENTS[align]}
      meet={
        <Link variant="nav" href="#popover-align-meet">
          Where we meet
        </Link>
      }
      bring={
        <Link variant="nav" href="#popover-align-bring">
          What to bring
        </Link>
      }
    />
  ),
})
