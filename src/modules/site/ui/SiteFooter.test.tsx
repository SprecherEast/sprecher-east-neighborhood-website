// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { TOUCH_MIN_HEIGHT } from '@/platform/ui/layoutSizes'

import type { FooterContent } from '../domain/nav'
import { CONTACT_PATH } from './headerButtons'
import { SiteFooter } from './SiteFooter'

afterEach(cleanup)

const events = { href: '/events', label: 'Events', external: false }
const renderFooter = (content: Partial<FooterContent> = {}) =>
  render(<SiteFooter links={[events]} forumAddress={null} {...content} />)

describe('SiteFooter (#741)', () => {
  it('names its columns with h2 headings, so the page outline has no skipped level', () => {
    renderFooter()

    expect(screen.getByRole('heading', { name: 'Quick Links', level: 2 })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Get in Touch', level: 2 })).toBeTruthy()
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
  })

  it('makes the logo and the links tall enough to tap', () => {
    renderFooter()

    for (const link of [
      screen.getByRole('link', { name: /Sprecher\s*East/ }),
      screen.getByRole('link', { name: 'Events' }),
    ]) {
      expect(link.className).toContain(TOUCH_MIN_HEIGHT)
    }
  })

  it('says the site is unofficial, made with AI tools and reviewed by a neighbor, and claims no initiative', () => {
    renderFooter()

    expect(
      screen.getByText(
        'This is an unofficial neighborhood site, made with AI tools and reviewed by a neighbor.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/initiative|association/i)).toBeNull()
  })

  it('lists its links in order, then the forum link, opening in a new tab (#485)', () => {
    renderFooter({
      links: [events, { href: 'https://city.example.org', label: 'City', external: true }],
      forumAddress: 'https://forum.example.org',
    })

    const nav = screen.getByRole('navigation', { name: 'Footer' })
    const links = Array.from(nav.querySelectorAll('a'))
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/events',
      'https://city.example.org',
      'https://forum.example.org/',
    ])
    expect(links[2]?.textContent).toMatch(/^Neighborhood forum/)
    expect(links[2]?.getAttribute('target')).toBe('_blank')
  })

  it('links "Contact us" to the Contact page the header’s button opens, from one constant', () => {
    renderFooter()

    expect(screen.getByRole('link', { name: 'Contact us' }).getAttribute('href')).toBe(CONTACT_PATH)
  })

  it('draws no forum link for an address that is not a plain https one', () => {
    renderFooter({ forumAddress: 'http://forum.example.org' })

    expect(screen.queryByRole('link', { name: /Neighborhood forum/ })).toBeNull()
  })
})
