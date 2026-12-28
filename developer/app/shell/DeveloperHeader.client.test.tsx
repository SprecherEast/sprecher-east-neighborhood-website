// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/platform/theme/ThemeProvider.client'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { DeveloperHeader, HEADER_BAR, WIDE_QUERY } from './DeveloperHeader.client'

const open = vi.hoisted(() => ({ segment: null as string | null }))
vi.mock('next/navigation', () => ({
  useSelectedLayoutSegment: () => open.segment,
  usePathname: () => '/',
}))

const GROUPS = [
  {
    slug: 'actions',
    title: 'Actions',
    components: [{ name: 'Button', id: 'button', configurations: [] }],
  },
]
let widen: () => void
const page = (basePath = '') => (
  <ThemeProvider>
    <DeveloperHeader groups={GROUPS} basePath={basePath} />
    <h3 id="button" tabIndex={-1}>
      Button
    </h3>
  </ThemeProvider>
)
const openMenu = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
  return within(screen.getByRole('dialog', { name: 'Menu' }))
}

beforeEach(() => {
  open.segment = null
  window.location.hash = ''
  const listeners = new Set<() => void>()
  let wide = false
  widen = () => {
    wide = true
    listeners.forEach((listener) => listener())
  }
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === WIDE_QUERY && wide
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DeveloperHeader', () => {
  it('links to the home page, the showcase and the map, and marks the open one', () => {
    open.segment = 'map'
    render(page())
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link')

    expect(links.map((link) => link.textContent)).toEqual([
      'Home',
      'Component showcase',
      'System map',
    ])
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([null, null, 'page'])
  })

  it('marks Home on the home page', () => {
    render(page())
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page')
  })

  it('has the light and dark switch as its last control', () => {
    render(page())
    const controls = screen.getByRole('banner').querySelectorAll('a, button')
    expect(controls[controls.length - 1].getAttribute('role')).toBe('switch')
  })

  it('opens the menu with the pages and the components, and Escape gives focus back', async () => {
    render(page())
    const menu = await openMenu()
    expect(menu.getByRole('link', { name: 'System map' })).toBeTruthy()
    expect(menu.getByRole('searchbox', { name: 'Find a component' })).toBeTruthy()
    await expectAccessible(document.body)

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open menu' }))
  })

  it('jumps from the menu to a component, closes, and moves focus there', async () => {
    open.segment = 'showcase'
    render(page())
    const menu = await openMenu()
    await userEvent.type(menu.getByRole('searchbox'), 'button{Enter}')

    expect(window.location.hash).toBe('#button')
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement?.id).toBe('button'))
  })

  it('leads to the showcase from another page, under the folder the pages are served from', async () => {
    open.segment = 'map'
    render(page('/developer-preview'))
    const menu = await openMenu()
    await userEvent.click(menu.getByText('Actions'))
    expect(menu.getByRole('link', { name: 'Button' }).getAttribute('href')).toBe(
      '/developer-preview/showcase/#button',
    )
  })

  it('closes the menu when the screen grows to the width that has the side navigation', async () => {
    render(page())
    await openMenu()
    widen()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it("starts the wide layout at the theme's `lg`, and draws the site header's own bar", () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, '../../..', file), 'utf8')
    const lg = /--breakpoint-lg:\s*([\d.]+rem)/.exec(read('src/app/(frontend)/globals.css'))?.[1]
    expect(WIDE_QUERY).toBe(`(min-width: ${lg})`)
    // The site's bar can't be shared without changing it (#1531), so a change to its look fails here
    expect(read('src/modules/site/ui/SiteHeaderBar.client.tsx')).toContain(HEADER_BAR)
  })
})
