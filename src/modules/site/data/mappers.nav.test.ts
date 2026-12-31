import { describe, expect, it } from 'vitest'

import type { Footer, Header } from '@/payload-types'

import { toFooterContent, toHeaderNavLinks } from './mappers'

const item = (label: string, url: string, newTab = false) => ({
  link: { type: 'custom' as const, label, url, newTab },
})
const gone = { link: { type: 'reference' as const, label: 'Gone', reference: null } }

describe('toHeaderNavLinks', () => {
  const header = (...navItems: NonNullable<Header['navItems']>): Header => ({ id: 1, navItems })

  it('turns the editors’ nav items into plain links, in order', () => {
    expect(toHeaderNavLinks(header(item('Events', '/events'), item('City', 'https://x.test', true)))).toEqual([
      { href: '/events', label: 'Events', external: false },
      { href: 'https://x.test', label: 'City', external: true },
    ])
  })

  it('resolves a link to a page by its address', () => {
    const page = {
      link: {
        type: 'reference' as const,
        label: 'About',
        reference: { relationTo: 'pages' as const, value: { id: 2, slug: 'about' } as never },
      },
    }

    expect(toHeaderNavLinks(header(page))).toEqual([
      { href: '/about', label: 'About', external: false },
    ])
  })

  it('keeps a Contact link: the header bar leaves it out beside its own button (#1916)', () => {
    expect(toHeaderNavLinks(header(item('Events', '/events'), item('Contact', '/contact')))).toEqual([
      { href: '/events', label: 'Events', external: false },
      { href: '/contact', label: 'Contact', external: false },
    ])
  })

  it('keeps an item’s submenu links as its children, in order, dropping ones that go nowhere', () => {
    const menu = {
      ...item('Resources', '/resources'),
      subItems: [item('Utilities', '/resources/utilities'), gone, item('City', 'https://x.test', true)],
    }

    expect(toHeaderNavLinks(header(menu))).toEqual([
      {
        href: '/resources',
        label: 'Resources',
        external: false,
        children: [
          { href: '/resources/utilities', label: 'Utilities', external: false },
          { href: 'https://x.test', label: 'City', external: true },
        ],
      },
    ])
  })

  it('leaves an item with no usable submenu links a plain link', () => {
    expect(toHeaderNavLinks(header({ ...item('Resources', '/resources'), subItems: [gone] }))).toEqual([
      { href: '/resources', label: 'Resources', external: false },
    ])
  })

  it('leaves out a link that goes nowhere, and copes with no nav items', () => {
    expect(toHeaderNavLinks(header(gone))).toEqual([])
    expect(toHeaderNavLinks({})).toEqual([])
  })
})

describe('toFooterContent', () => {
  const footer = (fields: Omit<Footer, 'id'>): Footer => ({ id: 1, ...fields })

  it('turns the footer’s links into plain links, in order, leaving out ones that go nowhere', () => {
    expect(
      toFooterContent(footer({ navItems: [item('Map', '/map'), gone, item('City', 'https://x.test', true)] })),
    ).toEqual({
      links: [
        { href: '/map', label: 'Map', external: false },
        { href: 'https://x.test', label: 'City', external: true },
      ],
      forumAddress: null,
    })
  })

  it('gives the forum address as stored, for the forum rule to check', () => {
    expect(toFooterContent(footer({ forumUrl: 'http://not-https.test' })).forumAddress).toBe(
      'http://not-https.test',
    )
  })

  it('gives no forum address and no links for an empty footer', () => {
    expect(toFooterContent(footer({ navItems: null, forumUrl: '' }))).toEqual({
      links: [],
      forumAddress: null,
    })
    expect(toFooterContent({})).toEqual({ links: [], forumAddress: null })
  })
})
