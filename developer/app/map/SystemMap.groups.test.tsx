// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

// jsdom has no canvas or WebGL: the graph is a stand-in that lists what would be drawn
vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

const drawn = () => within(screen.getByRole('list', { name: 'Drawn nodes', hidden: true }))
const details = () => screen.getByRole('region', { name: 'Details' })
const search = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.type(screen.getByRole('combobox', { name: /Find a part/ }), text)
  await user.click(
    within(screen.getByRole('listbox', { name: 'Search results' })).getAllByRole('option')[0],
  )
}

describe('the system map page: picking a group or the site from the search', () => {
  it('opens a collapsed group and shows it, as a click on it does, instead of picking an undrawn node', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^Collapse/ }))
    expect(drawn().queryByRole('button', { name: 'Decision records', hidden: true })).toBeNull()
    await search(user, 'Governance')
    expect(drawn().getByRole('button', { name: 'Decision records', hidden: true })).toBeTruthy()
    expect(within(details()).getByRole('heading', { name: 'Governance' })).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Governance'])
  })

  it('shows the root, with its domains open, when the site is picked', async () => {
    show()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^Collapse/ }))
    await search(user, 'Sprecher East')
    expect(within(details()).getByRole('heading', { name: 'Sprecher East' })).toBeTruthy()
    expect(drawn().getByRole('button', { name: 'Governance', hidden: true })).toBeTruthy()
  })
})
