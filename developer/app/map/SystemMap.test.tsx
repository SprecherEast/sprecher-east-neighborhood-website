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
const node = (name: string) => drawn().getByRole('button', { name, hidden: true })
const search = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByRole('combobox', { name: /Find a part/ }), text)
  await user.click(
    within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole('option')[0],
  )
}
const details = () => screen.getByRole('region', { name: 'Details' })
const section = (name: string) => within(details()).getByRole('region', { name })

describe('the system map page', () => {
  it('says what it was built from and the command that rebuilds it', () => {
    show()
    expect(screen.getByText(/Built 2026-01-01/)).toBeTruthy()
    expect(screen.getByText('npm run developer:build')).toBeTruthy()
  })

  it('has a switch for every relationship layer, the tables and the endpoints, and a chip per domain', () => {
    show()
    const layers = screen
      .getByRole('heading', { name: 'Relationships' })
      .closest('section') as HTMLElement
    expect(
      within(layers).getAllByRole('switch', { name: /Database tables|API endpoints/ }),
    ).toHaveLength(2)
    expect(within(layers).getAllByRole('switch')).toHaveLength(FIXTURE_GRAPH.layers.length + 4)
    const domains = screen
      .getByRole('heading', { name: /Domains/ })
      .closest('section') as HTMLElement
    expect(
      within(domains)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Site features', 'Libraries and jobs'])
  })

  it('drills down from the root to the domains, an area and its parts, with the way shown in the breadcrumb', async () => {
    show()
    const user = userEvent.setup()
    expect(
      drawn()
        .getAllByRole('button', { hidden: true })
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East'])
    await user.click(node('Sprecher East'))
    expect(node('Site features')).toBeTruthy()
    expect(within(section('Domains')).getByRole('button', { name: /Site features/ })).toBeTruthy()
    await user.click(node('Site features'))
    expect(node('Events')).toBeTruthy()
    expect(within(section('Areas')).getAllByRole('button')).toHaveLength(2)
    await user.click(node('Events'))
    expect(node('/events')).toBeTruthy()
    expect(within(section('Parts')).getByRole('button', { name: /\/events/ })).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Site features', 'Events'])
  })

  it('expands every domain at once, and collapses back to the domains', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^Expand all/ }))
    expect(node('Events')).toBeTruthy()
    expect(node('Other parts')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /^Collapse/ }))
    expect(drawn().queryByRole('button', { name: 'Events', hidden: true })).toBeNull()
    expect(node('Site features')).toBeTruthy()
  })

  it('switches a domain off with its chip, and shows one domain alone with Shift-click', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^Expand all/ }))
    const chip = screen.getByRole('button', { name: 'Libraries and jobs' })
    await user.click(chip)
    expect(chip.getAttribute('aria-pressed')).toBe('false')
    expect(drawn().queryByRole('button', { name: 'Other parts', hidden: true })).toBeNull()
    await user.click(chip)
    await user.keyboard('{Shift>}')
    await user.click(screen.getByRole('button', { name: 'Site features' }))
    await user.keyboard('{/Shift}')
    expect(drawn().queryByRole('button', { name: 'Libraries and jobs', hidden: true })).toBeNull()
  })

  it('finds a table by search: it is drawn, and its details show what is known, with no empty section', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'venue')
    expect(node('venues')).toBeTruthy()
    expect(within(details()).getByRole('heading', { name: 'venues' })).toBeTruthy()
    expect(within(section('At a glance')).getByText('collection:venues')).toBeTruthy()
    expect(within(details()).queryByText(/No summary/)).toBeNull()
    expect(within(details()).queryByRole('region', { name: 'Watch out' })).toBeNull()
  })

  it('picks an area’s own part as the area: it is drawn, and the breadcrumb does not repeat its name', async () => {
    show()
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox', { name: /Find a part/ }), 'Events')
    const options = within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole(
      'option',
    )
    await user.click(options.find((o) => /module/i.test(o.textContent ?? '')) as HTMLElement)
    expect(node('Events')).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Site features', 'Events'])
  })

  it('shows a table’s columns with their kinds, and the parts that point at it', async () => {
    show()
    const user = userEvent.setup()
    await search(user, 'events')
    expect(within(section('Fields')).getByText('venue')).toBeTruthy()
    expect(within(section('Fields')).getByRole('button', { name: /Link 1/ })).toBeTruthy()
    expect(within(section('Referenced by')).getByRole('button', { name: /posts/ })).toBeTruthy()
  })

  it('shows the twelve most connected in a list and the rest behind "+N more"', async () => {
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
    const more = within(section('Used by')).getByRole('button', { name: /^\+\d+ more$/ })
    await user.click(more)
    expect(within(section('Used by')).queryByRole('button', { name: /more$/ })).toBeNull()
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
    expect(within(legend).getByText('More inside')).toBeTruthy()
    // the foot that holds it never turns the wrapping list back into a sideways scroller
    expect(legend.parentElement?.className).not.toMatch(/overflow-x|flex-nowrap|nowrap/)
  })

  it('opens the help with every shortcut on the question mark key', async () => {
    show()
    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Fit view/)).toBeTruthy()
    // it describes the map as it is: the root first, the details in sections, solo on a domain chip
    expect(within(dialog).getByText(/opens on one node/)).toBeTruthy()
    expect(within(dialog).getByText(/Shift-click a domain chip/)).toBeTruthy()
    expect(within(dialog).queryByText(/tabs|“Only”|opens on the areas/)).toBeNull()
  })

  it('does not take the shortcut keys while a search is being typed', async () => {
    show()
    await userEvent.setup().type(screen.getByRole('combobox', { name: /Find a part/ }), '?')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('centres the glow on the drawing between the panels, not on the whole page', () => {
    const { container } = show()
    const backdrop = container.querySelector('[data-map-backdrop]') as HTMLElement
    expect(backdrop.style.getPropertyValue('--glow-x')).toMatch(
      /^calc\(\d+px \+ \(100% - \d+px\) \/ 2\)$/,
    )
  })

  it('makes no network request', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    show()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('passes the accessibility check, on the root and with a part picked and its legend and chips shown', async () => {
    const { container } = show()
    await expectAccessible(container)
    await search(userEvent.setup(), 'events')
    await expectAccessible(container)
  })

  it('gives every pressable chip in the details at least the 24 px target, and 44 px to a finger', async () => {
    show()
    await search(userEvent.setup(), 'events')
    const chips = within(details())
      .getAllByRole('button')
      .filter((b) => b.className.includes('rounded-full'))
    expect(chips.length).toBeGreaterThan(0)
    for (const chip of chips.filter((b) => !b.className.includes('h-auto')))
      expect(chip.className, chip.textContent ?? '').toMatch(/min-h-(6|11|8|9)/)
  })
})
