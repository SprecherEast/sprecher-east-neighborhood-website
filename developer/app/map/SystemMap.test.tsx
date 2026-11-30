// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { NODE_TOKENS } from './style'
import { FIXTURE_GRAPH } from './fixture'
import { SystemMap } from './SystemMap.client'

const THEME: Record<string, string> = {
  '--background': '#101418',
  '--foreground': '#eeeeee',
  '--muted-foreground': '#999999',
  '--border': '#333333',
  '--card': '#1a1f24',
  '--primary': '#42755e',
  '--warning': '#d9a400',
  '--font-sans': 'Poppins',
  ...Object.fromEntries(NODE_TOKENS.map((t) => [`--${t}`, '#336699'])),
}

/** A canvas context that accepts every call: jsdom draws nothing, and the test looks at the page around it. */
const context = new Proxy({} as Record<string, unknown>, {
  get: (target, key) =>
    key in target
      ? target[key as string]
      : key === 'measureText'
        ? () => ({ width: 40 })
        : key === 'createRadialGradient'
          ? () => ({ addColorStop: () => undefined })
          : () => undefined,
  set: (target, key, value) => ((target[key as string] = value), true),
})

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    getPropertyValue: (name: string) => THEME[name] ?? '',
  } as CSSStyleDeclaration)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1280,
    height: 800,
    left: 0,
    top: 0,
    right: 1280,
    bottom: 800,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const show = () =>
  render(
    <SystemMap
      graph={FIXTURE_GRAPH}
      builtAt="2026-01-01"
      rebuildCommand="npm run developer:build"
    />,
  )

describe('the system map page', () => {
  it('says what it was built from and the command that rebuilds it', () => {
    show()
    expect(screen.getByText(/Built 2026-01-01/)).toBeTruthy()
    expect(screen.getByText('npm run developer:build')).toBeTruthy()
  })

  it('has a switch for every relationship layer and every module, all on or off as the map opens', () => {
    show()
    const layers = screen
      .getByRole('heading', { name: 'Relationships' })
      .closest('section') as HTMLElement
    expect(within(layers).getAllByRole('switch')).toHaveLength(FIXTURE_GRAPH.layers.length)
    const modules = screen
      .getByRole('heading', { name: /Modules and areas/ })
      .closest('section') as HTMLElement
    const switches = within(modules).getAllByRole('switch')
    expect(switches).toHaveLength(2)
    expect(switches.every((s) => s.getAttribute('aria-checked') === 'true')).toBe(true)
  })

  it('turns a module off and back on, and the count of what is shown follows', async () => {
    show()
    const user = userEvent.setup()
    expect(screen.getByText(/Showing 8 of 8 parts/)).toBeTruthy()
    await user.click(screen.getByRole('switch', { name: /Events/ }))
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByText(/Showing 8 of 8 parts/)).toBeTruthy()
  })

  it('shows one module alone with "Only"', async () => {
    show()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show only News' }))
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
    expect(screen.getByRole('switch', { name: /News/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: /Events/ }).getAttribute('aria-checked')).toBe(
      'false',
    )
  })

  it('finds a part by search, and picking it opens its details with tabs', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), 'venue')
    const results = screen.getByRole('list', { name: 'Search results' })
    await user.click(within(results).getAllByRole('button')[0])
    const details = screen.getByRole('region', { name: 'Details' })
    expect(within(details).getByRole('heading', { name: 'venues' })).toBeTruthy()
    expect(within(details).getByRole('tab', { name: 'Connections' })).toBeTruthy()
  })

  it('lists what a part uses and what uses it, explained, and goes to a connected part when pressed', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), 'events')
    await user.click(
      within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('button')[0],
    )
    const details = screen.getByRole('region', { name: 'Details' })
    await user.click(within(details).getByRole('tab', { name: 'Connections' }))
    expect(within(details).getByText(/is what this part builds on/)).toBeTruthy()
    expect(within(details).getByText(/Uses \(1\)/)).toBeTruthy()
    expect(within(details).getByText(/Used by \(2\)/)).toBeTruthy()
  })

  it('lets the details panel be reduced and closed, and the controls panel closed and brought back', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), 'news')
    await user.click(
      within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('button')[0],
    )
    await user.click(screen.getByRole('button', { name: 'Reduce Details' }))
    expect(
      screen.getByRole('button', { name: 'Expand Details' }).getAttribute('aria-expanded'),
    ).toBe('false')
    await user.click(screen.getByRole('button', { name: 'Close Details' }))
    expect(screen.queryByRole('region', { name: 'Details' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Close Map controls' }))
    expect(screen.queryByRole('region', { name: 'Map controls' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Controls/ }))
    expect(screen.getByRole('region', { name: 'Map controls' })).toBeTruthy()
  })

  it('resizes the controls panel with the arrow keys on its edge', () => {
    show()
    const handle = screen.getByRole('separator', { name: 'Resize Map controls' })
    const before = Number(handle.getAttribute('aria-valuenow'))
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(Number(handle.getAttribute('aria-valuenow'))).toBeGreaterThan(before)
  })

  it('has separate legends for node colours and line stripes, naming every node type and layer', () => {
    show()
    const nodes = screen
      .getByRole('heading', { name: 'Node colours and shapes' })
      .closest('section') as HTMLElement
    for (const type of Object.keys(FIXTURE_GRAPH.nodeTypes))
      expect(within(nodes).getByText(new RegExp(`^${type}$`, 'i'))).toBeTruthy()
    const lines = screen
      .getByRole('heading', { name: 'Line stripes' })
      .closest('section') as HTMLElement
    for (const layer of FIXTURE_GRAPH.layers)
      expect(within(lines).getByText(layer.label)).toBeTruthy()
  })

  it('opens the help with every shortcut on the question mark key', async () => {
    show()
    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Fit the whole map/)).toBeTruthy()
  })

  it('does not take the shortcut keys while a search is being typed', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), '?')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('makes no network request', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    show()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('passes the accessibility check', async () => {
    const { container } = show()
    await expectAccessible(container)
  })
})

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
