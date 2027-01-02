// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/platform/theme/ThemeProvider.client'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import ShowcaseGroupPage, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
} from './[group]/page'
import { GROUPS } from './groups'
import ShowcasePage from './page'
import { HEADERS } from './samples'
import { NOT_LISTED } from './offList'
import { FIRST_SHOWN, idOf, MAIN_COMPONENTS, MAIN_GROUPS } from './shortList'
import { USED_ON } from './usedOn'

// The test runner gives a picture's address; the build gives its size too
vi.mock('./pictures/sprecher-east-map.jpg', () => ({
  default: { src: '/map.jpg', width: 1200, height: 900 },
}))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = (page: ReactNode = <ShowcasePage />) => render(<ThemeProvider>{page}</ThemeProvider>)
const paramsOf = (group: string) => ({ params: Promise.resolve({ group: idOf(group) }) })
const showGroup = async (group: string) => show(await ShowcaseGroupPage(paramsOf(group)))

const cardOf = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('li') as HTMLElement
/** The components a page shows, in order */
const shown = (container: HTMLElement) =>
  [...container.querySelectorAll('li:has([data-sample]) h2:not([data-sample] h2)')].map(
    (heading) => heading.textContent,
  )
const pathOf = (link: HTMLElement) => link.getAttribute('href')?.replace(/\/$/, '')

/** Links to a place on the same page, with every optional part switched on, that lead nowhere */
const deadLinks = (container: HTMLElement) => {
  for (const off of container.querySelectorAll('[role="switch"][aria-checked="false"]')) {
    fireEvent.click(off)
  }
  const links = [...container.querySelectorAll('a[href^="#"]')]
  return links.filter((link) => {
    const id = link.getAttribute('href')?.slice(1) ?? ''
    return container.querySelectorAll(`[id="${id}"]`).length !== 1
  })
}

describe('the first page of the component showcase', () => {
  it('shows only the short set, each with something to try', () => {
    const { container } = show()
    expect(shown(container)).toEqual(FIRST_SHOWN)
    for (const name of FIRST_SHOWN) {
      expect(cardOf(name).querySelector('[data-sample]')?.childElementCount).toBeGreaterThan(0)
    }
  })

  it('links to the page of every group and says what is in it', () => {
    show()
    const more = screen.getByRole('region', { name: 'More components' })
    const links = within(more).getAllByRole('link')
    const jump = screen.getByRole('link', { name: 'More components' }).getAttribute('href')
    expect(jump).toBe(`#${more.id}`)
    expect(links.map(({ textContent }) => textContent)).toEqual([
      ...MAIN_GROUPS.map(({ title }) => title),
      'Headers',
      'Not on the list',
    ])
    for (const link of links) {
      const id = idOf(link.textContent as string)
      expect(pathOf(link)).toBe(`/showcase/${id}`)
      // The group's address on the page before it had its own, which someone may have kept
      expect(document.getElementById(id)?.contains(link)).toBe(true)
    }
    for (const { name } of MAIN_COMPONENTS) {
      expect(more.textContent).toContain(name)
    }
  })

  it('has no link to a missing part of the page', () => {
    expect(deadLinks(show().container)).toEqual([])
  })

  it('has one h1, and passes axe', async () => {
    const { container } = show()
    expect(container.querySelectorAll('h1:not([inert] h1)')).toHaveLength(1)
    await expectAccessible(container)
  })
})

describe('a group’s own page', () => {
  it('exists for every group and for nothing else', () => {
    expect(generateStaticParams()).toEqual(GROUPS.map(({ id }) => ({ group: id })))
    expect(new Set(GROUPS.map(({ id }) => id)).size).toBe(MAIN_GROUPS.length + 2)
    expect(dynamicParams).toBe(false)
  })

  it.each(MAIN_GROUPS.map(({ title, components }) => ({ title, components })))(
    'shows each component of $title with its line, a real sample and where the site uses it',
    async ({ title, components }) => {
      const { container } = await showGroup(title)
      expect(shown(container)).toEqual(components.map(({ name }) => name))
      for (const { name, purpose } of components) {
        const card = cardOf(name)
        expect(within(card).getByText(purpose)).toBeTruthy()
        expect(card.querySelector('[data-sample]')?.childElementCount, name).toBeGreaterThan(0)
        const { label, href } = USED_ON[name]
        expect(card.textContent).toContain(`Used on: ${label}`)
        if (href) {
          expect(within(card).getByRole('link', { name: label }).getAttribute('href')).toBe(href)
        }
      }
    },
  )

  it('gives every component but the map and the article text something to change', async () => {
    const without: string[] = []
    for (const { title, components } of MAIN_GROUPS) {
      await showGroup(title)
      for (const { name } of components) {
        if (cardOf(name).querySelector('[data-sample][inert]')) without.push(name)
      }
      cleanup()
    }
    // The page header is live too; it is `inert` only so that its h1 isn't the page's second
    expect(without).toEqual(['Page header', 'Map', 'Rich text'])
  })

  it('shows the headers made from the components', async () => {
    await showGroup('Headers')
    for (const { name } of HEADERS) {
      expect(cardOf(name).querySelector('[data-sample]')?.textContent).toBeTruthy()
    }
  })

  it('shows what is not on the list, with the true counts, and says nothing has changed', async () => {
    const { container } = await showGroup('Not on the list')
    const inside = MAIN_COMPONENTS.flatMap(({ pieces }) => [...pieces]).length
    const others = NOT_LISTED.flatMap(({ changes }) =>
      changes.flatMap(({ pieces }) => [...pieces]),
    ).length
    expect(container.textContent).toContain(
      `The kit has ${inside + others} pieces. ${inside} sit inside`,
    )
    expect(container.textContent).toContain(`the other ${others} are here`)
    expect(container.textContent).toContain('Nothing has changed yet')
    for (const { title, changes } of NOT_LISTED) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeTruthy()
      for (const { pieces } of changes) {
        expect(screen.getByText(pieces.join(', '))).toBeTruthy()
      }
    }
  })

  it('leads back to the first page and to the other groups, and marks its own', async () => {
    await showGroup('Headers')
    expect(pathOf(screen.getByRole('link', { name: 'Component showcase' }))).toBe('/showcase')
    const nav = screen.getByRole('navigation', { name: 'Groups' })
    const links = within(nav).getAllByRole('link')
    expect(links.map(pathOf)).toEqual(GROUPS.map(({ id }) => `/showcase/${id}`))
    expect(links.filter((link) => link.ariaCurrent ?? link.getAttribute('aria-current'))).toEqual([
      within(nav).getByRole('link', { name: 'Headers' }),
    ])
  })

  it.each(GROUPS.map(({ title }) => title))(
    '%s has no link to a missing part of its page',
    async (title) => {
      expect(deadLinks((await showGroup(title)).container)).toEqual([])
    },
  )

  it.each(GROUPS.map(({ title }) => title))(
    '%s has its own title, one h1, and passes axe',
    async (title) => {
      const { container } = await showGroup(title)
      expect((await generateMetadata(paramsOf(title))).title).toBe(title)
      const h1s = container.querySelectorAll('h1:not([inert] h1)')
      expect([...h1s].map(({ textContent }) => textContent)).toEqual([title])
      await expectAccessible(container)
    },
  )
})
