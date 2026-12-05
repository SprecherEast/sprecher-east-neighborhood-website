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
  it('slides the details in, on a screen wide enough to float them', async () => {
    show()
    await userEvent.setup().click(node('Events'))
    expect(details().className).toContain('map-details-in')
  })

  it('opens with the centre and every domain open: the domains and their areas show at once, the areas closed', () => {
    show()
    const names = drawn()
      .getAllByRole('button', { hidden: true })
      .map((b) => b.textContent)
    expect(names).toContain('Sprecher East')
    expect(names).toContain('Business areas')
    expect(names).toContain('Events')
    expect(names).not.toContain('/events')
  })

  it('opens a closed area on a click and selects it, with the way shown in the breadcrumb', async () => {
    show()
    const user = userEvent.setup()
    await user.click(node('Events'))
    expect(node('/events')).toBeTruthy()
    expect(within(details()).getByRole('heading', { name: 'Events' })).toBeTruthy()
    expect(within(section('Parts')).getByRole('button', { name: /\/events/ })).toBeTruthy()
    const crumbs = screen.getByRole('navigation', { name: 'Where you are on the map' })
    expect(
      within(crumbs)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Sprecher East', 'Business areas', 'Events'])
  })

  it('only selects an area that is already open on a click, and closes it on a double-click', async () => {
    show()
    const user = userEvent.setup()
    await user.click(node('Events'))
    await user.click(node('Events'))
    expect(node('/events')).toBeTruthy()
    await user.dblClick(node('Events'))
    expect(drawn().queryByRole('button', { name: '/events', hidden: true })).toBeNull()
  })

  it('leaves a closed area open after a double-click on it: its first click opened it', async () => {
    show()
    const user = userEvent.setup()
    await user.dblClick(node('Events'))
    expect(node('/events')).toBeTruthy()
  })

  it('selects a part on a click and leaves its area open', async () => {
    show()
    const user = userEvent.setup()
    await user.click(node('Events'))
    await user.click(node('/events'))
    expect(node('/events')).toBeTruthy()
    expect(within(details()).getByRole('heading', { name: '/events' })).toBeTruthy()
  })

  it('closes an open domain on a double-click, taking its areas with it, and opens it on another', async () => {
    show()
    const user = userEvent.setup()
    await user.dblClick(node('Business areas'))
    expect(drawn().queryByRole('button', { name: 'Events', hidden: true })).toBeNull()
    await user.dblClick(node('Business areas'))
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

  it('opens a closed group from a link in the details, and never closes an open one', async () => {
    // the clicks are a second apart, so none is taken for a double-click
    let clock = 0
    vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000))
    show()
    const user = userEvent.setup()
    await user.click(node('Business areas'))
    const link = () => within(details()).getAllByRole('button', { name: /Events/ })[0]
    await user.click(link())
    expect(node('/events')).toBeTruthy()
    // the same link again, from the details: it only selects
    await user.click(node('Business areas'))
    await user.click(link())
    expect(node('/events')).toBeTruthy()
  })
})
