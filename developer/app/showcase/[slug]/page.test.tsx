// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { readShowcase } from '../../shell/showcaseIndex'
import { pagesOf } from '../../shell/showcasePages'
import { found, holdPreviews } from '../nearScreen.testkit'
import Page, { generateMetadata, generateStaticParams } from './page'

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
}))
vi.mock(
  'next/link',
  async () => (await import('@/platform/ui/testing/nextLinkDouble')).nextLinkDouble,
)

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// The page waits for its client examples, so drawing it has to be waited for too
const open = async (slug: string) => {
  const page = await Page(at(slug))
  const view = await act(async () => render(<main>{page}</main>))
  await screen.findByRole('heading', { level: 1 })
  return view
}
const at = (slug: string) => ({ params: Promise.resolve({ slug }) })
const pages = readShowcase(process.cwd()).flatMap(pagesOf)
const BUTTON = found(pages.find(({ slug }) => slug === 'button'))
// A group's page with both kinds: components with examples, and some that wait for theirs
const GROUP = found(
  pages.find(({ own, shown, waiting }) => !own && shown.length > 0 && waiting.length > 0),
)

describe('the pages of the showcase', () => {
  it('are one for each the index gives, titled by what it shows, and no others', async () => {
    expect(generateStaticParams()).toEqual(pages.map(({ slug }) => ({ slug })))
    expect(await generateMetadata(at('button'))).toEqual({ title: 'Button' })
    await expect(Page(at('nothing'))).rejects.toThrow('not found')
  })

  it.each(pages.map(({ slug }) => slug))(
    'draw every configuration of %s once, at the place its link leads to, with no id twice',
    async (slug) => {
      const { container } = await open(slug)
      const { shown, waiting } = found(pages.find((page) => page.slug === slug))
      const examples = shown.flatMap((component) => component.examples)
      expect([...container.querySelectorAll('article[id]')].map(({ id }) => id)).toEqual(
        examples.map(({ id }) => id),
      )
      for (const { id } of [...shown, ...waiting, ...examples]) {
        expect(container.querySelector<HTMLElement>(`[id="${id}"]`)?.tabIndex, id).toBe(-1)
      }
      const ids = [...container.querySelectorAll('[id]')].map(({ id }) => id)
      expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
      expect(container.textContent).not.toContain('This example did not load.')
    },
  )

  it("name a component's options as the index declares them", async () => {
    await open('button')
    const properties = found(screen.getByRole('heading', { name: 'Properties' }).parentElement)
    // A shared page has one per component: as landmarks they would all be called the same
    expect(screen.queryByRole('region', { name: 'Properties' })).toBeNull()
    const variant = within(properties).getByText('variant').closest('div')
    const { options, description } = found(
      BUTTON.own?.properties.find(({ name }) => name === 'variant'),
    )
    expect(
      [...(variant?.querySelectorAll('[class*="rounded-full"]') ?? [])].map((o) => o.textContent),
    ).toEqual(options)
    expect(variant?.textContent).toContain(description)
  })

  it('list the files that use a component over the page, and Escape closes them', async () => {
    await open('button')
    const { usedBy } = found(BUTTON.own)
    const trigger = screen.getByRole('button', { name: `Used in ${usedBy.length} files` })
    await userEvent.click(trigger)
    const links = within(
      screen.getByRole('dialog', { name: 'Files that use Button' }),
    ).getAllByRole('link')
    expect(
      links.map((link) => decodeURIComponent(link.getAttribute('href') ?? '').split('/main/')[1]),
    ).toEqual(usedBy)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('head each smaller component of a group, then name those with no example yet', async () => {
    await open(GROUP.slug)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(GROUP.title)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      ...GROUP.shown.map(({ name }) => name),
      'No example yet',
    ])
    for (const { name, description, file } of [...GROUP.shown, ...GROUP.waiting]) {
      expect(document.body.textContent).toContain(description)
      // jsdom joins the hidden words without their space
      const code = screen.getByRole('link', { name: new RegExp(`^Code ?of ${name} on GitHub`) })
      expect(code.getAttribute('href')?.endsWith(`/${file}`)).toBe(true)
    }
  })

  it.each(['button', GROUP.slug])('pass an axe check (%s)', async (slug) => {
    const { container } = await open(slug)
    await expectAccessible(container)
  })
})
