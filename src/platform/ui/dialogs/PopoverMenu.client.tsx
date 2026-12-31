'use client'

import * as Popover from '@radix-ui/react-popover'
import { cva } from 'class-variance-authority'
import React from 'react'

import { cn } from '@/platform/ui/cn'

import { GLASS_SURFACE } from '../glassSurface'

/** The header submenu's panel, with the size of the look that uses it: `menu` and `list` are the same panel. */
const menuPanel = (size: string) =>
  cn(
    'z-50',
    size,
    'nav-menu-slide rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg',
  )

/**
 * How the panel looks and how far it stands from its trigger. `menu` is the site header's submenu panel; `glass` is
 * the glass of a floating tool panel (the system map's), rounded like those panels, and set further off so it clears
 * a pill that holds its trigger; `list` is the menu's panel for a list of any length, which scrolls inside it.
 */
const panelVariants = cva('', {
  variants: {
    surface: {
      menu: menuPanel('min-w-60'),
      list: menuPanel(
        'max-h-[min(20rem,var(--radix-popover-content-available-height))] w-72 overflow-y-auto overscroll-contain',
      ),
      glass: cn('pointer-events-auto z-30 min-w-44 rounded-2xl p-1.5', GLASS_SURFACE),
    },
  },
  defaultVariants: { surface: 'menu' },
})

const OFFSET = { menu: 8, list: 8, glass: 16 } as const

export type PopoverMenuProps = {
  /** The element that opens the panel when pressed (a button); it gets the expanded state and the panel's id */
  trigger: React.ReactElement
  /** The panel's accessible name */
  label: string
  /** Its rows: one `PopoverMenuItem` each */
  children: React.ReactNode
  /** The panel: a menu, a list that scrolls when it is long, or the glass of a floating tool */
  surface?: 'menu' | 'list' | 'glass'
  /** Which edge of the trigger the panel lines up with */
  align?: 'start' | 'center' | 'end'
  /**
   * Renders the panel where it is placed rather than at the end of the page, so it takes the surface tokens of the
   * part of the page that holds it (a tool's own theme)
   */
  inPlace?: boolean
  /**
   * Called as the panel closes, before focus goes back to the trigger; call `preventDefault()` on the event to move
   * focus elsewhere (when a pick removes the trigger, say)
   */
  onCloseFocus?: (event: Event) => void
}

/**
 * A button that opens a short list of actions or links when pressed, never on hover: Radix's popover, which closes on
 * Escape (focus back on the trigger), a press outside and a pick. The kit's one popover list: the header's submenu
 * (`NavMenu`) and the system map's folded breadcrumb steps place it.
 */
export function PopoverMenu({
  trigger,
  label,
  children,
  surface = 'menu',
  align = 'start',
  inPlace = false,
  onCloseFocus,
}: PopoverMenuProps) {
  const content = (
    <Popover.Content
      aria-label={label}
      align={align}
      sideOffset={OFFSET[surface]}
      className={panelVariants({ surface })}
      onCloseAutoFocus={onCloseFocus}
    >
      <ul>{children}</ul>
    </Popover.Content>
  )
  return (
    <Popover.Root>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      {inPlace ? content : <Popover.Portal>{content}</Popover.Portal>}
    </Popover.Root>
  )
}

/** One row of a `PopoverMenu`: its child (a link or a button) closes the panel when pressed. */
export function PopoverMenuItem({ children }: { children: React.ReactElement }) {
  return (
    <li>
      <Popover.Close asChild>{children}</Popover.Close>
    </li>
  )
}
