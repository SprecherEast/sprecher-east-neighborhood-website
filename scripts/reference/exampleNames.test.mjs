import { describe, expect, it } from 'vitest'

import { exampleAnchor, exampleTitle } from './exampleNames.mjs'

describe('the name and link of an example', () => {
  it.each([
    ['SecondTabOpen', 'Second tab open', 'second-tab-open'],
    // a one-letter word is a word of its own
    ['OnABrandBand', 'On a brand band', 'on-a-brand-band'],
    ['InAList', 'In a list', 'in-a-list'],
    // capitals that belong together stay together
    ['SidebarCTA', 'Sidebar cta', 'sidebar-cta'],
    ['CMSLink', 'Cms link', 'cms-link'],
    ['Default', 'Default', 'default'],
  ])('splits %s into its words', (name, title, anchor) => {
    expect(exampleTitle(name)).toBe(title)
    expect(exampleAnchor(name)).toBe(anchor)
  })
})
