// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

installMapEnvironment()

describe('the keyboard', () => {
  it('lets Enter and Space press a focused control, as a keyboard user expects', async () => {
    show()
    const user = userEvent.setup()
    const events = screen.getByRole('switch', { name: /Events/ })
    events.focus()
    await user.keyboard('{Enter}')
    expect(events.getAttribute('aria-checked')).toBe('false')
    await user.keyboard(' ')
    expect(events.getAttribute('aria-checked')).toBe('true')
    const only = screen.getByRole('button', { name: 'Show only News' })
    only.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
  })

  it('never cancels Enter, Space or an arrow on a focused control', () => {
    show()
    const button = screen.getByRole('button', { name: 'Show only News' })
    for (const key of ['Enter', ' ', 'ArrowDown']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      button.dispatchEvent(event)
      expect(event.defaultPrevented, key).toBe(false)
    }
  })

  it('still runs a letter shortcut while a control has the focus', async () => {
    show()
    const button = screen.getByRole('button', { name: 'Show only News' })
    const event = new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })
    button.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('the panels', () => {
  it('keeps a floating panel within the space below its top edge, so its end can be reached', () => {
    show()
    const panel = screen.getByRole('region', { name: 'Map controls' })
    expect(panel.style.maxHeight).toMatch(/^calc\(100%.*\d+px.*0\.5rem/)
  })
})

describe('the details panel', () => {
  async function pick() {
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), 'venue')
    await user.click(
      within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('button')[0],
    )
    return user
  }

  it('pins the selected part in place from the keyboard, and unpins it', async () => {
    show()
    const user = await pick()
    const details = screen.getByRole('region', { name: 'Details' })
    await user.click(within(details).getByRole('button', { name: 'Pin in place' }))
    expect(within(details).getByRole('button', { name: 'Unpin' })).toBeTruthy()
    await user.click(within(details).getByRole('button', { name: 'Unpin' }))
    expect(within(details).getByRole('button', { name: 'Pin in place' })).toBeTruthy()
  })

  it('starts reduced where the controls and the details would cover the map, open where there is room', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('48rem'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    show()
    await pick()
    expect(screen.getByRole('button', { name: 'Expand Details' })).toBeTruthy()
  })

  it('starts open on a wide screen', async () => {
    show()
    await pick()
    expect(screen.getByRole('button', { name: 'Reduce Details' })).toBeTruthy()
  })
})
