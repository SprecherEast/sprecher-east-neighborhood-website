import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { hasOwnPage, readShowcase } from './showcaseIndex'
import { pagesOf } from './showcasePages'

const groups = readShowcase(path.resolve(__dirname, '../../..'))
const components = groups.flatMap((group) => group.components)
const pages = groups.flatMap(pagesOf)

describe('the pages of the showcase', () => {
  it('put every component on exactly one page', () => {
    const placed = pages.flatMap(({ shown, waiting }) => [...shown, ...waiting])
    expect(placed.map((c) => c.name).sort()).toEqual(components.map((c) => c.name).sort())
  })

  it('give a component with a lot to show its own, and keep the others together', () => {
    const own = pages.flatMap((page) => page.own?.name ?? [])
    expect(own).toEqual(expect.arrayContaining(['Button', 'Badge', 'Tabs']))
    expect(own).not.toContain('Logo')
    for (const { own, shown } of pages) if (own) expect(shown).toEqual([own])
  })

  it('have an address each, so no component takes a group’s', () => {
    const slugs = pages.map(({ slug }) => slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('have a title each, so no two panels say the same', () => {
    const titles = pages.map(({ title }) => title)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('are where the links to their components and configurations lead', () => {
    for (const { href, shown, waiting } of pages) {
      for (const component of [...shown, ...waiting]) {
        expect(component.href).toBe(hasOwnPage(component) ? href : `${href}#${component.id}`)
        for (const example of component.examples) expect(example.href).toBe(`${href}#${example.id}`)
      }
    }
  })
})
