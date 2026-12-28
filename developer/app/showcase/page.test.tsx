// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { readShowcase } from '../shell/showcaseIndex'
import Layout from './layout'
import Page from './page'

afterEach(cleanup)
const showcase = (
  <Layout>
    <Page />
  </Layout>
)

describe('the showcase page', () => {
  it('has one h1 and a heading for each group of the index', () => {
    render(<Page />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      readShowcase(process.cwd()).map((group) => group.title),
    )
  })

  it('gives every link of the side navigation the place it names, which can take focus', () => {
    const { container } = render(showcase)
    const links = [...container.querySelectorAll('nav a')]
    expect(links.length).toBeGreaterThan(100)

    for (const link of links) {
      const place = document.getElementById(link.getAttribute('href')?.slice(1) ?? '')
      expect(place?.textContent, link.getAttribute('href') ?? '').toBe(link.textContent)
      expect(place?.tabIndex).toBe(-1)
    }
  })

  it('passes an axe check', async () => {
    const { container } = render(showcase)
    await expectAccessible(container)
  }, 30_000)
})
