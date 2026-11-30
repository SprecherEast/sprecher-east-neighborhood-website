// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { FIXTURE_GRAPH } from './fixture'
import { SystemMap } from './SystemMap.client'
import { installMapEnvironment, show } from './systemMap.testkit'
import type { MapGraph } from './types'

// jsdom has no canvas or WebGL: the graph is a stand-in that lists what would be drawn
vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

const drawn = () => within(screen.getByRole('list', { name: 'Drawn nodes', hidden: true }))
const search = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByRole('searchbox', { name: /Find a part/ }), text)
  await user.click(
    within(screen.getByRole('list', { name: 'Search results' })).getAllByRole('button')[0],
  )
}

describe('the system map page', () => {
  it('says what it was built from and the command that rebuilds it', () => {
    show()
    expect(screen.getByText(/Built 2026-01-01/)).toBeTruthy()
    expect(screen.getByText('npm run developer:build')).toBeTruthy()
  })

  it('has a switch for every relationship layer and every area, all on as the map opens', () => {
    show()
    const layers = screen
      .getByRole('heading', { name: 'Relationships' })
      .closest('section') as HTMLElement
    expect(within(layers).getAllByRole('switch')).toHaveLength(FIXTURE_GRAPH.layers.length)
    const areas = screen.getByRole('heading', { name: 'Areas' }).closest('section') as HTMLElement
    const switches = within(areas).getAllByRole('switch')
    expect(switches).toHaveLength(3)
    expect(switches.every((s) => s.getAttribute('aria-checked') === 'true')).toBe(true)
  })

  it('opens on one node per area, and a click on an area opens it in place', async () => {
    show()
    const user = userEvent.setup()
    expect(screen.getByText(/3 areas shown of 8 parts/)).toBeTruthy()
    await user.click(drawn().getByRole('button', { name: 'Events', hidden: true }))
    expect(drawn().getByRole('button', { name: 'venues', hidden: true })).toBeTruthy()
    expect(screen.getByText(/2 areas and 4 parts shown/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'All areas' }))
    expect(screen.getByText(/3 areas shown of 8 parts/)).toBeTruthy()
  })

  it('opens and closes every area at once', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Open all' }))
    expect(screen.getByText(/8 parts shown/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close all' }))
    expect(screen.getByText(/3 areas shown/)).toBeTruthy()
  })

  it('turns an area off and back on, and shows one area alone with "Only"', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('switch', { name: /Events/ }))
    expect(screen.getByText(/2 areas shown/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Show all' }))
    await user.click(screen.getByRole('button', { name: 'Show only News' }))
    expect(screen.getByText(/1 area shown of/)).toBeTruthy()
    expect(screen.getByRole('switch', { name: /Events/ }).getAttribute('aria-checked')).toBe(
      'false',
    )
  })

  it('finds a part by search: picking it opens its area and its details, in tabs', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'venue')
    expect(drawn().getByRole('button', { name: 'venues', hidden: true })).toBeTruthy()
    const details = screen.getByRole('region', { name: 'Details' })
    expect(within(details).getByRole('heading', { name: 'venues' })).toBeTruthy()
    for (const tab of ['Overview', /Uses/, /Used by/])
      expect(within(details).getByRole('tab', { name: tab })).toBeTruthy()
  })

  it('lists what a part uses and what uses it on their own tabs', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'events')
    const details = screen.getByRole('region', { name: 'Details' })
    await user.click(within(details).getByRole('tab', { name: 'Uses 1' }))
    expect(within(details).getAllByRole('button', { name: /venues/ }).length).toBeGreaterThan(0)
    await user.click(within(details).getByRole('tab', { name: 'Used by 2' }))
    expect(within(details).getAllByRole('button', { name: /posts/ }).length).toBeGreaterThan(0)
    expect(within(details).getAllByRole('button', { name: /\/events/ }).length).toBeGreaterThan(0)
  })

  it('shows the twelve most connected neighbours and the rest behind "+N more"', async () => {
    const extra = Array.from({ length: 14 }, (_, i) => `screen:/p${i}`)
    const graph: MapGraph = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        ...extra.map((id) => ({ ...FIXTURE_GRAPH.nodes[7], id, name: id.slice(7) })),
      ],
      edges: [
        ...FIXTURE_GRAPH.edges,
        ...extra.map((from) => ({
          from,
          to: 'collection:venues',
          type: 'uses',
          layer: 'code',
          count: 1,
          via: [],
        })),
      ],
    }
    render(<SystemMap graph={graph} builtAt="2026-01-01" rebuildCommand="x" />)
    const user = userEvent.setup()
    await search(user, 'venue')
    const details = screen.getByRole('region', { name: 'Details' })
    await user.click(within(details).getByRole('tab', { name: /Used by/ }))
    const more = within(details).getByRole('button', { name: /^\+\d+ more$/ })
    await user.click(more)
    expect(within(details).queryByRole('button', { name: /more$/ })).toBeNull()
  })

  it('lets the details panel be reduced and closed, and the controls panel closed and brought back', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'news')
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

  it('keeps the legend folded on the overview and explains only what is around the part in focus', async () => {
    show()
    expect(screen.queryByRole('heading', { name: 'Kinds of part' })).toBeNull()
    await search(userEvent.setup(), 'venue')
    const legend = screen
      .getByRole('heading', { name: 'Kinds of part' })
      .closest('section') as HTMLElement
    expect(within(legend).getByText('Content types')).toBeTruthy()
    expect(within(legend).queryByText('Screens and components')).toBeNull()
    const lines = screen
      .getByRole('heading', { name: 'Line stripes' })
      .closest('section') as HTMLElement
    expect(within(lines).getByText('Data model')).toBeTruthy()
    expect(within(lines).queryByText('Code dependencies')).toBeNull()
  })

  it('keeps the legend in view inside the details where it cannot dock along the bottom, as on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    show()
    await search(userEvent.setup(), 'venue')
    const details = screen.getByRole('region', { name: 'Details' })
    const legend = within(details).getByRole('group', { name: 'Legend' })
    expect(within(legend).getByText('Content types')).toBeTruthy()
    expect(within(legend).getByText('Data model')).toBeTruthy()
  })

  it('opens the help with every shortcut on the question mark key', async () => {
    show()
    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Fit the whole map/)).toBeTruthy()
  })

  it('does not take the shortcut keys while a search is being typed', async () => {
    show()
    await userEvent.setup().type(screen.getByRole('searchbox', { name: /Find a part/ }), '?')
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
