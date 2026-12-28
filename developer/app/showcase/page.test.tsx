// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { readShowcase } from '../shell/showcaseIndex'
import Layout from './layout'
import { comeNear, holdPreviews } from './nearScreen.testkit'
import Page from './page'

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const groups = readShowcase(process.cwd())
const components = groups.flatMap((group) => group.components)
const showcase = async () => <Layout>{await Page()}</Layout>
const panel = (name: string) => within(screen.getByRole('article', { name }))

describe('the showcase page', () => {
  it('has one h1 and a heading for each group of the index', async () => {
    render(await Page())
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      groups.map((group) => group.title),
    )
  })

  it('has a panel for every component of the index, in its group', async () => {
    const { container } = render(await Page())
    for (const group of groups) {
      const section = document.getElementById(group.id)?.closest('section')
      const names = [...(section?.querySelectorAll('article h3') ?? [])].map((h) => h.textContent)
      expect(names.sort(), group.title).toEqual(group.components.map((c) => c.name).sort())
    }
    expect(container.querySelectorAll('article')).toHaveLength(components.length)
  })

  it('gives each panel its description, its use count, and a link to its code', async () => {
    const { container } = render(await Page())
    for (const { id, name, description, file, usedBy } of components) {
      const article = container.querySelector(`[id="${id}"]`)
      expect(article?.textContent, name).toContain(description)
      expect(article?.textContent, name).toContain(
        usedBy.length === 0 ? 'Not used directly' : `Used in ${usedBy.length} file`,
      )
      expect(article?.querySelector('a')?.getAttribute('href')?.endsWith(`/${file}`)).toBe(true)
    }
  })

  it('draws a preview for the components with examples, and says which groups wait for theirs', async () => {
    const { container } = render(await Page())
    const drawn = [...container.querySelectorAll('article:has([data-preview])')].map((a) => a.id)
    expect(drawn).toEqual(components.filter((c) => c.preview).map((c) => c.id))
    expect(
      screen.queryAllByText(/not in the showcase yet$/).map((line) => line.textContent),
    ).toEqual(
      groups
        .map((group) => group.components.filter((c) => !c.preview).length)
        .filter((count) => count > 0)
        .map((count) => `${count} not in the showcase yet`),
    )
  })

  it('lists the files over the page from the use count, so no panel grows, and Escape closes them', async () => {
    render(await Page())
    const usedBy = components.find((c) => c.name === 'Button')?.usedBy ?? []
    const trigger = panel('Button').getByRole('button', { name: `Used in ${usedBy.length} files` })
    await userEvent.click(trigger)

    const list = screen.getByRole('dialog', { name: 'Files that use Button' })
    expect(document.getElementById('button')?.contains(list)).toBe(false)
    const links = within(list).getAllByRole('link')
    expect(
      links.map((link) => decodeURIComponent(link.getAttribute('href') ?? '').split('/main/')[1]),
    ).toEqual(usedBy)

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('lets no preview make its panel wider', async () => {
    const { container } = render(await Page())
    for (const preview of container.querySelectorAll('[data-preview]')) {
      expect(preview.parentElement?.className).toContain('min-w-0')
    }
  })

  it('names the link to the code, for a screen reader and on hover', async () => {
    render(await Page())
    const link = panel('Alert').getByRole('link', { name: /^Code of Alert on GitHub/ })
    expect(link.title).toBe('See the code of Alert on GitHub')
  })

  it('gives every link of the side navigation the place it names, which can take focus', async () => {
    const { container } = render(await showcase())
    const links = [...container.querySelectorAll('nav a')]
    expect(links.length).toBeGreaterThan(100)

    for (const link of links) {
      const place = document.getElementById(link.getAttribute('href')?.slice(1) ?? '')
      const name = place?.querySelector('h3') ?? place
      expect(name?.textContent, link.getAttribute('href') ?? '').toBe(link.textContent)
      expect(place?.tabIndex).toBe(-1)
    }
  })

  it('passes an axe check, with its previews drawn', async () => {
    const { container } = render(await showcase())
    await comeNear()
    await expectAccessible(container)
  }, 60_000)
})
