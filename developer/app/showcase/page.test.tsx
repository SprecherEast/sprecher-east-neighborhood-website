// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/platform/theme/ThemeProvider.client'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import ShowcasePage from './page'
import { HEADERS } from './samples'
import { groupId, MAIN_GROUPS, NOT_LISTED } from './shortList'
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

const show = () =>
  render(
    <ThemeProvider>
      <ShowcasePage />
    </ThemeProvider>,
  )
const cardOf = (group: string, name: string) => {
  const heading = within(screen.getByRole('region', { name: group })).getByRole('heading', {
    level: 3,
    name,
  })
  return heading.closest('li') as HTMLElement
}

describe('the component showcase', () => {
  it('shows each main component with its line, a real sample and where the site uses it', () => {
    show()
    for (const { title, components } of MAIN_GROUPS) {
      for (const { name, purpose } of components) {
        const card = cardOf(title, name)
        expect(within(card).getByText(purpose)).toBeTruthy()
        expect(card.querySelector('[data-sample]')?.childElementCount, name).toBeGreaterThan(0)
        const { label, href } = USED_ON[name]
        expect(card.textContent).toContain(`Used on: ${label}`)
        if (href) {
          expect(within(card).getByRole('link', { name: label }).getAttribute('href')).toBe(href)
        }
      }
    }
  })

  it('gives every component but the map and the article text something to change', () => {
    show()
    const without = MAIN_GROUPS.flatMap(({ title, components }) =>
      components
        .filter(({ name }) => cardOf(title, name).querySelector('[data-sample][inert]'))
        .map(({ name }) => name),
    )
    // The page header is live too; it is `inert` only so that its h1 isn't the page's second
    expect(without).toEqual(['Page header', 'Map', 'Rich text'])
  })

  it('shows the headers made from the components', () => {
    show()
    for (const { name } of HEADERS) {
      expect(cardOf('Headers', name).querySelector('[data-sample]')?.textContent).toBeTruthy()
    }
  })

  it('links to each group of the page', () => {
    const { container } = show()
    const nav = screen.getByRole('navigation', { name: 'Groups' })
    for (const link of within(nav).getAllByRole('link')) {
      const target = container.querySelector(link.getAttribute('href') as string)
      expect(target?.getAttribute('aria-label')).toBe(link.textContent)
    }
    expect(within(nav).getAllByRole('link')).toHaveLength(MAIN_GROUPS.length + 2)
  })

  it('ends with what is not on the list, with the true counts, and says nothing has changed', () => {
    show()
    const last = screen.getAllByRole('region').at(-1) as HTMLElement
    expect(last.id).toBe(groupId('Not on the list'))
    const inside = MAIN_GROUPS.flatMap(({ components }) =>
      components.flatMap(({ pieces }) => [...pieces]),
    ).length
    const others = NOT_LISTED.flatMap(({ changes }) =>
      changes.flatMap(({ pieces }) => [...pieces]),
    ).length
    expect(last.textContent).toContain(
      `The kit has ${inside + others} pieces. ${inside} sit inside`,
    )
    expect(last.textContent).toContain(`the other ${others} are here`)
    expect(last.textContent).toContain('Nothing has changed yet')
    for (const { title, changes } of NOT_LISTED) {
      expect(within(last).getByRole('heading', { level: 3, name: title })).toBeTruthy()
      for (const { pieces } of changes) {
        expect(within(last).getByText(pieces.join(', '))).toBeTruthy()
      }
    }
  })

  it('has one h1 outside the still samples, and passes axe', async () => {
    const { container } = show()
    expect(container.querySelectorAll('h1:not([inert] h1)')).toHaveLength(1)
    await expectAccessible(container)
  })
})
