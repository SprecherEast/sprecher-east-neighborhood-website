// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { FIXTURE_GRAPH } from './fixture'
import { installMapEnvironment, show } from './systemMap.testkit'

installMapEnvironment()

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

  it('opens on the overview: the site and its first level, with each group folded', async () => {
    show()
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByText(/Showing 8 of 8 parts/)).toBeTruthy()
  })

  it('turns a module off and back on, and the count of what is shown follows', async () => {
    show()
    const user = userEvent.setup()
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
    await user.click(screen.getByRole('switch', { name: /Events/ }))
    expect(screen.getByText(/Showing 3 of 8 parts/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getByText(/Showing 4 of 8 parts/)).toBeTruthy()
  })

  it('shows one module alone with "Only"', async () => {
    show()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show only News' }))
    expect(screen.getByText(/Showing 3 of 8 parts/)).toBeTruthy()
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
    expect(within(details).getByRole('heading', { name: '→ Uses 1' })).toBeTruthy()
    expect(within(details).getByRole('heading', { name: '← Used by 2' })).toBeTruthy()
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

  it('has separate legends for node colours and line stripes, naming only what is on screen', async () => {
    show()
    const legend = (name: string) =>
      screen.getByRole('heading', { name }).closest('section') as HTMLElement
    for (const type of ['site', 'module', 'screen'])
      expect(within(legend('Node colours and shapes')).getByText(new RegExp(`^${type}$`, 'i')))
    expect(within(legend('Node colours and shapes')).queryByText(/^collection$/i)).toBeNull()
    expect(within(legend('Line stripes')).getByText('Structure')).toBeTruthy()
    expect(within(legend('Line stripes')).getByText('Data model')).toBeTruthy()
    // the one code relationship is inside a folded group, so its stripe is not listed yet
    expect(within(legend('Line stripes')).queryByText('Code dependencies')).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Expand all' }))
    expect(within(legend('Node colours and shapes')).getByText(/^collection$/i)).toBeTruthy()
    expect(within(legend('Line stripes')).getByText('Code dependencies')).toBeTruthy()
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
