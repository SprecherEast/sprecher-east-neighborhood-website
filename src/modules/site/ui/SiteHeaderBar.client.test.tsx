// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Button, Link } from '@/platform/ui'
import { WIDE_QUERY } from '@/platform/ui/layoutSizes'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

import type { HeaderNavLink } from '../domain/nav'
import { SiteHeaderBar } from './SiteHeaderBar.client'

const links: HeaderNavLink[] = []

beforeEach(() => {
  // jsdom has no matchMedia; the header listens for the desktop breakpoint
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(cleanup)

const renderHeader = (navLinks = links) =>
  render(
    <SiteHeaderBar
      links={navLinks}
      accountMenu={<Link href="/account">Bar account</Link>}
      mobileAccountMenu={
        <>
          <Link href="/account">Drawer account</Link>
          <Button>Drawer sign out</Button>
        </>
      }
    />,
  )

describe('SiteHeaderBar', () => {
  it("follows the visitor's light or dark theme: it sets no theme of its own (#201)", () => {
    renderHeader()
    expect(screen.getByRole('banner').hasAttribute('data-theme')).toBe(false)
  })

  it('shows the account menu it is given in the bar, and the mobile one only in the menu', async () => {
    renderHeader()
    expect(screen.getByRole('link', { name: 'Bar account' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Drawer account' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    expect(screen.getByRole('link', { name: 'Drawer account' })).toBeTruthy()
  })

  it.each([
    ['link', 'Drawer account'],
    ['button', 'Drawer sign out'],
  ] as const)('closes the mobile menu when an account %s is used', async (role, name) => {
    renderHeader()
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

    await userEvent.click(screen.getByRole(role, { name }))

    expect(document.getElementById('mobile-menu')).toBeNull()
  })

  it('opens the menu as a dialog, and Escape closes it and returns focus to the toggle (#437)', async () => {
    renderHeader()
    const toggle = screen.getByRole('button', { name: 'Open menu' })
    await userEvent.click(toggle)

    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(toggle)
  })

  it('closes from its own close button', async () => {
    renderHeader()
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))

    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }))

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it("closes its menu at the width where the theme's `lg` starts (#545)", () => {
    // `layoutSizes.test.ts` holds the query and the stylesheet's breakpoint together
    const queries: string[] = []
    vi.stubGlobal('matchMedia', (query: string) => {
      queries.push(query)
      return { matches: false, addEventListener: () => {}, removeEventListener: () => {} }
    })

    renderHeader()

    expect(queries).toContain(WIDE_QUERY)
  })

  it('leaves out an editor’s Contact item, which it shows as its own button, in the bar and the menu', async () => {
    renderHeader([
      { href: '/events', label: 'Events', external: false },
      { href: '/contact', label: 'Contact', external: false },
    ])

    expect(screen.getByRole('link', { name: 'Events' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Contact' })).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    const menu = within(screen.getByRole('dialog', { name: 'Menu' }))
    expect(menu.getByRole('link', { name: 'Events' })).toBeTruthy()
    expect(menu.getAllByRole('link', { name: 'Contact' })).toHaveLength(1)
  })
})
