// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { installMapEnvironment, show } from './systemMap.testkit'

// jsdom has no canvas or WebGL: the graph is a stand-in that lists what would be drawn
vi.mock('next/dynamic', () => import('./graphStandIn'))

installMapEnvironment()

const drawn = () => within(screen.getByRole('list', { name: 'Drawn nodes', hidden: true }))
const node = (name: string) => drawn().getByRole('button', { name, hidden: true })
const details = () => screen.getByRole('region', { name: 'Details' })
const section = (name: string) => within(details()).getByRole('region', { name })

describe('the system map page, opened and clicked', () => {
  it('opens with the centre and every domain open: the domains and their areas show at once, the areas closed', () => {
    show()
    const names = drawn()
      .getAllByRole('button', { hidden: true })
      .map((b) => b.textContent)
    expect(names).toContain('Sprecher East')
    expect(names).toContain('Site features')
    expect(names).toContain('Events')
    expect(names).not.toContain('/events')
  })

  it('opens an area on a double-click and closes it on another, with the way shown in the breadcrumb', async () => {
    show()
    const user = userEvent.setup()
    // a click only shows the details: nothing opens
    await user.click(node('Events'))
    expect(drawn().queryByRole('button', { name: '/events', hidden: true })).toBeNull()
    expect(within(details()).getByRole('heading', { name: 'Events' })).toBeTruthy()
    await user.dblClick(node('Events'))
    expect(node('/events')).toBeTruthy()
    expect(within(section('Parts')).getByRole('button', { name: /\/events/ })).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Site features', 'Events'])
    await user.dblClick(node('Events'))
    expect(drawn().queryByRole('button', { name: '/events', hidden: true })).toBeNull()
  })

  it('closes a domain on a double-click, taking its areas with it', async () => {
    show()
    const user = userEvent.setup()
    await user.dblClick(node('Site features'))
    expect(drawn().queryByRole('button', { name: 'Events', hidden: true })).toBeNull()
    await user.dblClick(node('Site features'))
    expect(node('Events')).toBeTruthy()
  })

  it('clears what is selected when empty space is clicked', async () => {
    show()
    const user = userEvent.setup()
    await user.click(node('Events'))
    expect(node('Events').closest('li')?.getAttribute('data-lit')).toBe('true')
    await user.click(drawn().getByRole('button', { name: 'Empty space', hidden: true }))
    expect(node('Events').closest('li')?.getAttribute('data-lit')).toBe('false')
  })
})
