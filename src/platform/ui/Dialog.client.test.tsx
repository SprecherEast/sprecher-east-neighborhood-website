// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from './Button'
import { Dialog } from './Dialog.client'
import { expectAccessible } from './testing/expectAccessible'

afterEach(cleanup)

function Example({ hideTitle = false }: { hideTitle?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Filters"
      hideTitle={hideTitle}
      trigger={<Button>Open filters</Button>}
    >
      <Button>Apply</Button>
    </Dialog>
  )
}

describe('Dialog', () => {
  it('opens a named, modal dialog that moves focus inside (#437)', async () => {
    render(<Example />)
    await userEvent.click(screen.getByRole('button', { name: 'Open filters' }))

    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    await expectAccessible(document.body)
  })

  it('keeps a hidden title for screen readers', async () => {
    render(<Example hideTitle />)
    await userEvent.click(screen.getByRole('button', { name: 'Open filters' }))

    expect(screen.getByText('Filters').className).toContain('sr-only')
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()
  })

  it('closes on Escape and gives focus back to its trigger', async () => {
    render(<Example />)
    const trigger = screen.getByRole('button', { name: 'Open filters' })
    await userEvent.click(trigger)

    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('locks the page behind from scrolling while it is open', async () => {
    render(<Example />)
    await userEvent.click(screen.getByRole('button', { name: 'Open filters' }))

    expect(document.body.hasAttribute('data-scroll-locked')).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(document.body.hasAttribute('data-scroll-locked')).toBe(false)
  })

  it('can be a centered panel over the page, not the whole screen (#946)', async () => {
    render(
      <Dialog open onOpenChange={() => {}} title="An issue" placement="center">
        <p>Its text</p>
      </Dialog>,
    )

    const dialog = screen.getByRole('dialog', { name: 'An issue' })
    expect(dialog.className).toContain('rounded-2xl')
    expect(dialog.className).not.toContain('inset-0')
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    await expectAccessible(document.body)
  })

  describe('as a drawer (#1531)', () => {
    function Drawer({ onCloseFocus }: { onCloseFocus?: (event: Event) => void }) {
      const [open, setOpen] = useState(false)
      return (
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title="Menu"
          placement="drawer"
          trigger={<Button>Open menu</Button>}
          onCloseFocus={onCloseFocus}
        >
          <Button>Inside</Button>
        </Dialog>
      )
    }

    it('is a panel at the left edge that leaves part of the page in view', async () => {
      render(<Drawer />)
      await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

      const dialog = screen.getByRole('dialog', { name: 'Menu' })
      expect(dialog.className).toContain('left-0')
      expect(dialog.className).toContain('w-[min(20rem,calc(100%-3rem))]')
      expect(dialog.className).not.toContain('inset-0')
      expect(dialog.contains(document.activeElement)).toBe(true)
      await expectAccessible(document.body)
    })

    it('slides only for a reader who allows motion', async () => {
      render(<Drawer />)
      await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

      const moving = screen
        .getByRole('dialog')
        .className.split(' ')
        .filter((name) => name.includes('animate-'))
      expect(moving).toHaveLength(2)
      for (const name of moving) expect(name).toMatch(/^motion-safe:/)
    })

    it('lets a caller send focus elsewhere than the trigger as it closes', async () => {
      const onCloseFocus = vi.fn((event: Event) => event.preventDefault())
      render(<Drawer onCloseFocus={onCloseFocus} />)
      const trigger = screen.getByRole('button', { name: 'Open menu' })
      await userEvent.click(trigger)
      await userEvent.keyboard('{Escape}')

      await waitFor(() => expect(onCloseFocus).toHaveBeenCalledOnce())
      expect(document.activeElement).not.toBe(trigger)
    })
  })
})
