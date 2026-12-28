// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from '../Button'
import { expectAccessible } from '../testing/expectAccessible'
import { PopoverMenu, PopoverMenuItem } from './PopoverMenu.client'

afterEach(cleanup)

function Sample({
  onPick = () => {},
  inPlace,
  surface,
  onCloseFocus,
}: {
  onPick?: (name: string) => void
  inPlace?: boolean
  surface?: 'menu' | 'list' | 'glass'
  onCloseFocus?: (event: Event) => void
}) {
  return (
    <div data-testid="holder">
      <PopoverMenu
        label="More steps"
        inPlace={inPlace}
        surface={surface}
        onCloseFocus={onCloseFocus}
        trigger={<Button variant="ghost">More</Button>}
      >
        {['First', 'Second'].map((name) => (
          <PopoverMenuItem key={name}>
            <Button variant="ghost" onClick={() => onPick(name)}>
              {name}
            </Button>
          </PopoverMenuItem>
        ))}
      </PopoverMenu>
    </div>
  )
}

describe('PopoverMenu', () => {
  it('opens its list on a press, never on hover, and names it', async () => {
    const user = userEvent.setup()
    render(<Sample />)
    const trigger = screen.getByRole('button', { name: 'More' })
    await user.hover(trigger)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const panel = screen.getByRole('dialog', { name: 'More steps' })
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2)
    await expectAccessible(document.body)
  })

  it('keeps a long list in a panel that scrolls', async () => {
    render(<Sample surface="list" />)
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('dialog').className).toContain('overflow-y-auto')
  })

  it('closes on a pick, after running it, and on Escape with focus back on its trigger', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Sample onPick={onPick} />)
    const trigger = screen.getByRole('button', { name: 'More' })
    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Second' }))
    expect(onPick).toHaveBeenCalledWith('Second')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('renders at the end of the page by default, and where it is placed when asked', async () => {
    const user = userEvent.setup()
    render(<Sample />)
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(within(screen.getByTestId('holder')).queryByRole('dialog')).toBeNull()
    cleanup()
    render(<Sample inPlace />)
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(within(screen.getByTestId('holder')).getByRole('dialog')).toBeTruthy()
  })

  it('gives each surface its own shape: the header menu’s panel, or a rounded glass panel', async () => {
    const user = userEvent.setup()
    render(<Sample />)
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('dialog').className).toContain('rounded-lg')
    expect(screen.getByRole('dialog').className).toContain('bg-popover')
    cleanup()
    render(<Sample surface="glass" />)
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('dialog').className).toContain('rounded-2xl')
  })

  it('lets the caller move focus elsewhere as it closes', async () => {
    const user = userEvent.setup()
    const onCloseFocus = vi.fn((event: Event) => event.preventDefault())
    render(<Sample onCloseFocus={onCloseFocus} />)
    const trigger = screen.getByRole('button', { name: 'More' })
    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(onCloseFocus).toHaveBeenCalled()
    expect(document.activeElement).not.toBe(trigger)
  })
})
