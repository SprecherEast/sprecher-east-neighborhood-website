// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import type { NavGroup } from './filterNav'
import { ShowcaseNav } from './ShowcaseNav.client'

let scrolled: (string | null)[] = []
const open = vi.hoisted(() => ({ path: '/showcase/' }))
vi.mock('next/navigation', () => ({ usePathname: () => open.path }))
vi.mock(
  'next/link',
  async () => (await import('@/platform/ui/testing/nextLinkDouble')).nextLinkDouble,
)

// The places of a page the test stays on; `Button` has a page of its own
const GROUPS: NavGroup[] = [
  {
    slug: 'actions',
    title: 'Actions',
    href: '/showcase/actions/',
    components: [
      { name: 'Button', id: 'button', href: '/showcase/button/', configurations: [] },
      { name: 'ButtonRow', id: 'button-row', href: '#button-row', configurations: [] },
    ],
  },
  {
    slug: 'badges',
    title: 'Badges',
    href: '/showcase/badges/',
    components: [
      {
        name: 'Badge',
        id: 'badge',
        href: '#badge',
        configurations: [
          { title: 'Sizes', id: 'badge--sizes', href: '#badge--sizes' },
          { title: 'With icon', id: 'badge--with-icon', href: '#badge--with-icon' },
        ],
      },
      { name: 'DateBadge', id: 'date-badge', href: '#date-badge', configurations: [] },
    ],
  },
]
const box = () => screen.getByRole('searchbox', { name: 'Find a component' })
const linkNames = () => screen.queryAllByRole('link').map((link) => link.textContent)

beforeEach(() => {
  window.location.hash = ''
  open.path = '/showcase/'
  scrolled = []
  // jsdom has no layout, so it has no such method
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent)
  }
})
afterEach(cleanup)

describe('ShowcaseNav', () => {
  it('lists every group and component, each group closed until it is opened, and no configuration', () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    const nav = screen.getByRole('navigation', { name: 'Components' })
    const groups = [...container.querySelectorAll('details')]

    expect(groups.map((group) => group.open)).toEqual([false, false])
    expect(groups.map((group) => group.querySelector('summary')?.textContent)).toEqual([
      'Actions',
      'Badges',
    ])
    expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/showcase/button/',
      '#button-row',
      '#badge',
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

  it.each(['/showcase/button/', '/showcase/button'])(
    'opens the group of the page at %s and marks its component',
    (path) => {
      open.path = path
      const { container } = render(<ShowcaseNav groups={GROUPS} />)
      const groups = [...container.querySelectorAll('details')]
      expect(groups.map((group) => group.open)).toEqual([true, false])
      const marked = container.querySelectorAll('[aria-current]')
      expect([...marked].map((link) => link.textContent)).toEqual(['Button'])
    },
  )

  it("brings the open page's component into view in the list, which scrolls by itself", () => {
    open.path = '/showcase/button/'
    render(<ShowcaseNav groups={GROUPS} />)
    expect(scrolled).toEqual(['Button'])
  })

  it('opens the group whose smaller components the page shows', () => {
    open.path = '/showcase/badges/'
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    const groups = [...container.querySelectorAll('details')]
    expect(groups.map((group) => group.open)).toEqual([false, true])
  })

  it('keeps focus on a link that leads to another page of its group', () => {
    open.path = '/showcase/actions/'
    const { container, rerender } = render(<ShowcaseNav groups={GROUPS} />)
    const button = screen.getByRole('link', { name: 'Button' })
    button.focus()
    open.path = '/showcase/button/'
    rerender(<ShowcaseNav groups={GROUPS} />)
    expect(document.activeElement).toBe(button)

    // To another group's page: that group opens, this one closes
    open.path = '/showcase/badges/'
    rerender(<ShowcaseNav groups={GROUPS} />)
    const groups = [...container.querySelectorAll('details')]
    expect(groups.map((group) => group.open)).toEqual([false, true])
  })

  it('passes an axe check, whole and filtered', async () => {
    const { container } = render(<ShowcaseNav groups={GROUPS} />)
    await expectAccessible(container)
    await userEvent.type(box(), 'badge')
    await expectAccessible(container)
  })
})
