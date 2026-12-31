// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { readShowcase } from '../shell/showcaseIndex'
import { pagesOf } from '../shell/showcasePages'
import Layout from './layout'
import { comeNear, found, holdPreviews } from './nearScreen.testkit'
import Page from './page'
import { wordsOf } from './PagePanel'

vi.mock('next/navigation', () => ({ usePathname: () => '/showcase/' }))
vi.mock(
  'next/link',
  async () => (await import('@/platform/ui/testing/nextLinkDouble')).nextLinkDouble,
)

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const groups = readShowcase(process.cwd())
const components = groups.flatMap((group) => group.components)
const waiting = components.filter(({ examples }) => examples.length === 0)
const shownPages = groups.map((group) => ({
  title: group.title,
  pages: pagesOf(group).filter(({ shown }) => shown.length > 0),
}))

describe('the landing page of the showcase', () => {
  it('has one h1, and a heading for each group with something to show', async () => {
    render(await Page())
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      shownPages.filter(({ pages }) => pages.length > 0).map(({ title }) => title),
    )
  })

  it('has one panel for each page, under its group, that leads to it and draws a preview', async () => {
    const { container } = render(await Page())
    const panels = [...container.querySelectorAll('article')]
    expect(panels.map((panel) => panel.querySelector('a')?.getAttribute('href'))).toEqual(
      shownPages.flatMap(({ pages }) => pages.map(({ href }) => href)),
    )
    for (const panel of panels) {
      expect(panel.querySelectorAll('[data-preview]')).toHaveLength(1)
      expect(panel.querySelector('[data-preview]')?.parentElement?.className).toContain('min-w-0')
    }
  })

  it('says how much each page shows, and names the smaller components that share one', async () => {
    render(await Page())
    const button = screen.getByRole('link', { name: 'Button' }).closest('article')
    const { examples, description } = found(components.find(({ name }) => name === 'Button'))
    expect(button?.textContent).toContain(`${description}${examples.length} examples`)

    const [own, small] = [components[0], { ...components[1], examples: [examples[0]] }]
    const page = { slug: 'x', href: '/x/', title: 'X', own: null, waiting: [] }
    expect(wordsOf({ ...page, shown: [small, small] }, false)).toEqual({
      title: '2 smaller components',
      line: `${small.name}, ${small.name}`,
      foot: '2 examples',
    })
    expect(wordsOf({ ...page, shown: [small, small] }, true).title).toBe('2 components')
    expect(wordsOf({ ...page, shown: [small] }, true)).toMatchObject({
      title: small.name,
      foot: '1 example',
    })
    expect(wordsOf({ ...page, own, shown: [own] }, false).title).toBe(own.name)
  })

  it('names the components without an example once, in a closed list, each leading to its place', async () => {
    const { container } = render(await Page())
    const list = screen.getByText(`${waiting.length} components have no example yet`)
    const box = found(list.closest('details'))
    expect(box.open).toBe(false)
    const links = within(box).getAllByRole('link', { hidden: true })
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(
      waiting.map(({ name, href }) => [name, href]),
    )
    expect(container.querySelectorAll('article a')).toHaveLength(
      container.querySelectorAll('article').length,
    )
  })

  it('passes an axe check, with its previews drawn', async () => {
    const { container } = render(<Layout>{await Page()}</Layout>)
    await comeNear()
    await expectAccessible(container)
  }, 60_000)
})
