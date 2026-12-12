// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

// jsdom has no canvas or WebGL: the graph is a stand-in that lists what would be drawn
vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

describe('the keyboard', () => {
  it('moves the focus to the search box at once on /, so the next key typed lands in it', () => {
    show()
    fireEvent.keyDown(window, { key: '/' })
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: /Find a part/ }))
  })

  it('moves through the search results with the arrow keys, and Enter picks the highlighted one', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: /Find a part/ }), 'e')
    const options = within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole(
      'option',
    )
    expect(options[0].getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{ArrowDown}')
    expect(options[1].getAttribute('aria-selected')).toBe('true')
    const name = options[1].querySelector('span span')?.textContent ?? ''
    await user.keyboard('{Enter}')
    expect(
      within(screen.getByRole('region', { name: 'Details' })).getByRole('heading', { name }),
    ).toBeTruthy()
  })

  it('lets Enter and Space press a focused control, as a keyboard user expects', async () => {
    show()
    const user = userEvent.setup()
    const code = screen.getByRole('switch', { name: /Code dependencies/ })
    code.focus()
    await user.keyboard('{Enter}')
    expect(code.getAttribute('aria-checked')).toBe('false')
    await user.keyboard(' ')
    expect(code.getAttribute('aria-checked')).toBe('true')
    const chip = screen.getByRole('button', { name: 'Business areas' })
    chip.focus()
    await user.keyboard('{Enter}')
    expect(chip.getAttribute('aria-pressed')).toBe('false')
  })

  it('never cancels Enter, Space or an arrow on a focused control', () => {
    show()
    const button = screen.getByRole('button', { name: 'Business areas' })
    for (const key of ['Enter', ' ', 'ArrowDown']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      button.dispatchEvent(event)
      expect(event.defaultPrevented, key).toBe(false)
    }
  })

  it('still runs a letter shortcut while a control has the focus', async () => {
    show()
    const button = screen.getByRole('button', { name: 'Business areas' })
    const event = new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true })
    button.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('the panels', () => {
  it('keeps the controls within the space below their top edge and above the footer, so neither is covered', () => {
    show()
    const panel = screen.getByRole('region', { name: 'Map controls' })
    expect(panel.style.maxHeight).toMatch(/^calc\(100%.*\d+px.*2\.75rem/)
  })
})

describe('the details panel', () => {
  async function pick() {
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: /Find a part/ }), 'venue')
    await user.click(
      within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole('option')[0],
    )
    return user
  }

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

  it('reduces the controls when the details open below 1200 px, so the map keeps its room', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 1100,
      height: 800,
      left: 0,
      top: 0,
      right: 1100,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    show()
    expect(screen.getByRole('button', { name: 'Reduce Map controls' })).toBeTruthy()
    await pick()
    expect(screen.getByRole('button', { name: 'Expand Map controls' })).toBeTruthy()
  })

  it('starts open on a wide screen', async () => {
    show()
    await pick()
    expect(screen.getByRole('button', { name: 'Reduce Details' })).toBeTruthy()
  })

  it('lets the reader turn the single-key shortcuts off, and remembers it (WCAG 2.1.4)', async () => {
    window.localStorage.clear()
    show()
    const toggle = screen.getByRole('switch', { name: /Single-key shortcuts/ })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await userEvent.setup().click(toggle)
    expect(window.localStorage.getItem('sprecher-east-map-single-keys')).toBe('off')
    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(window, { key: '/' })
    expect(document.activeElement).not.toBe(screen.getByRole('combobox', { name: /Find a part/ }))
    // Escape and the arrows are not single characters, and keep working
    fireEvent.keyDown(window, { key: 'Escape' })
  })

  it('drops the focus on Expand all, so everything it opens is lit and named, not faded behind the pick', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: /Find a part/ }), 'venue')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('region', { name: 'Details' })).toBeTruthy()
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.keyDown(window, { key: 'e' })
    expect(screen.queryByRole('region', { name: 'Details' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Expand all/ }))
    expect(screen.queryByRole('region', { name: 'Details' })).toBeNull()
  })

  it('keeps the focus on a layer switch the reader turns, on a crowded screen too (WCAG 2.4.3)', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: /Find a part/ }), 'events')
    await user.keyboard('{Enter}')
    const expand = screen.queryByRole('button', { name: 'Expand Map controls' })
    if (expand) await user.click(expand)
    const tables = screen.getByRole('switch', { name: /Database tables/ })
    tables.focus()
    await user.keyboard(' ')
    expect(tables.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(tables)
    expect(screen.getByRole('button', { name: 'Reduce Map controls' })).toBeTruthy()
    // the next switch is still there for the next key
    await user.tab()
    expect(
      (document.activeElement as HTMLElement).closest('[aria-label="Map controls"]'),
    ).toBeTruthy()
  })
})
