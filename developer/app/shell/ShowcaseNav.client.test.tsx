// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import type { NavGroup } from './filterNav'
import { ShowcaseNav } from './ShowcaseNav.client'

const GROUPS: NavGroup[] = [
  {
    slug: 'actions',
    title: 'Actions',
    components: [{ name: 'Button', id: 'button', configurations: [] }],
  },
  {
    slug: 'badges',
    title: 'Badges',
    components: [
      {
        name: 'Badge',
        id: 'badge',
        configurations: [
          { title: 'Sizes', id: 'badge--sizes' },
          { title: 'With icon', id: 'badge--with-icon' },
        ],
      },
      { name: 'DateBadge', id: 'date-badge', configurations: [] },
    ],
  },
]
const box = () => screen.getByRole('searchbox', { name: 'Find a component' })
const linkNames = () => screen.queryAllByRole('link').map((link) => link.textContent)

beforeEach(() => {
  window.location.hash = ''
})
afterEach(cleanup)

describe('ShowcaseNav', () => {
  it('lists every group, component and configuration, each group closed until it is opened', () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    const nav = screen.getByRole('navigation', { name: 'Components' })
    const groups = [...container.querySelectorAll('details')]

    expect(groups.map((group) => group.open)).toEqual([false, false])
    expect(groups.map((group) => group.querySelector('summary')?.textContent)).toEqual([
      'Actions',
      'Badges',
    ])
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '#button',
      '#badge',
      '#badge--sizes',
      '#badge--with-icon',
      '#date-badge',
    ])
  })

  it('filters as the reader types, opens what it finds and says how many there are', async () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    await userEvent.type(box(), 'icon')

    expect(linkNames()).toEqual(['Badge', 'With icon'])
    expect(container.querySelector('details')?.open).toBe(true)
    expect(screen.getByRole('status').textContent).toBe('1 component found')

    await userEvent.clear(box())
    expect(container.querySelectorAll('details')).toHaveLength(2)
    expect(container.querySelector('details')?.open).toBe(false)
  })

  it('says so when nothing matches', async () => {
    render(<ShowcaseNav groups={GROUPS} />)
    await userEvent.type(box(), 'zebra')

    expect(linkNames()).toEqual([])
    expect(screen.getByRole('status').textContent).toBe('Nothing matches. Try a shorter word.')
  })

  it('jumps to the best match on Enter', async () => {
    const onNavigate = vi.fn()
    render(<ShowcaseNav groups={GROUPS} onNavigate={onNavigate} />)
    await userEvent.type(box(), 'date{Enter}')

    expect(window.location.hash).toBe('#date-badge')
    expect(onNavigate).toHaveBeenCalledWith('date-badge')
  })

  it('stays where it is on Enter with nothing typed or nothing found', async () => {
    const onNavigate = vi.fn()
    render(<ShowcaseNav groups={GROUPS} onNavigate={onNavigate} />)
    await userEvent.type(box(), '{Enter}')
    await userEvent.type(box(), 'zebra{Enter}')

    expect(onNavigate).not.toHaveBeenCalled()
    expect(window.location.hash).toBe('')
  })

  it('reaches a found configuration with the keyboard alone', async () => {
    render(<ShowcaseNav groups={GROUPS} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(box())
    await userEvent.keyboard('sizes')
    const group = within(screen.getByRole('navigation')).getByText('Badges').closest('summary')

    await userEvent.tab()
    expect(document.activeElement).toBe(group)
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe('Sizes')
    await userEvent.keyboard('{Enter}')
    expect(window.location.hash).toBe('#badge--sizes')
  })

  it('leads to the showcase from another page', () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} page="/preview/showcase/" />)
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/preview/showcase/#button')
  })

  it('passes an axe check, whole and filtered', async () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    await expectAccessible(container)
    await userEvent.type(box(), 'badge')
    await expectAccessible(container)
  })
})
