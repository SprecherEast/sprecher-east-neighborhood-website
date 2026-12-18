import { describe, expect, it } from 'vitest'

import { isHeaderButtonPath, withoutHeaderButtons } from './headerButtons'

describe('isHeaderButtonPath', () => {
  it('is true for the contact page, which the header shows as a button', () => {
    expect(isHeaderButtonPath('/contact')).toBe(true)
    expect(isHeaderButtonPath('/contact/?from=nav')).toBe(true)
  })

  it('is false for other pages', () => {
    expect(isHeaderButtonPath('/contact-us')).toBe(false)
    expect(isHeaderButtonPath('/events')).toBe(false)
  })
})

describe('withoutHeaderButtons', () => {
  it('leaves out an item for a page the header has its own button for, keeping the rest in order', () => {
    const links = [
      { href: '/events', label: 'Events', external: false },
      { href: '/contact', label: 'Contact', external: false },
      { href: '/posts', label: 'News', external: false },
    ]

    expect(withoutHeaderButtons(links).map(({ label }) => label)).toEqual(['Events', 'News'])
  })
})
