import { describe, expect, it } from 'vitest'

import { bestMatch, filterNav, type NavGroup } from './filterNav'

const component = (name: string, configurations: string[] = []) => ({
  name,
  id: name.toLowerCase(),
  href: `/${name.toLowerCase()}/`,
  configurations: configurations.map((title) => ({
    title,
    id: `${name}-${title}`.toLowerCase().replaceAll(' ', '-'),
    href: '',
  })),
})
const group = (slug: string, title: string, components: NavGroup['components']) => ({
  slug,
  title,
  href: `/${slug}/`,
  components,
})
const GROUPS: NavGroup[] = [
  group('form', 'Form fields', [component('FieldTextArea')]),
  group('badges', 'Badges', [component('Badge', ['Default', 'With icon']), component('DateBadge')]),
  group('display', 'Display', [component('Text'), component('KeyFacts')]),
]
const names = (query: string) =>
  filterNav(GROUPS, query).flatMap((group) => group.components.map((c) => c.name))

describe('filterNav', () => {
  it('shows everything, untouched, for an empty or blank search', () => {
    expect(filterNav(GROUPS, '  ')).toBe(GROUPS)
  })

  it('finds a component by any part of its name, in any letter case, with all its configurations', () => {
    expect(names('BADGE')).toEqual(['Badge', 'DateBadge'])
    expect(filterNav(GROUPS, 'badge')[0].components[0].configurations).toHaveLength(2)
  })

  it('finds a name written as separate words', () => {
    expect(names('key facts')).toEqual(['KeyFacts'])
    expect(names('keyfacts')).toEqual(['KeyFacts'])
  })

  it('finds a configuration by its name, showing its component and only that configuration', () => {
    const [group] = filterNav(GROUPS, 'icon')
    expect(group.components.map((c) => c.name)).toEqual(['Badge'])
    expect(group.components[0].configurations.map((c) => c.title)).toEqual(['With icon'])
  })

  it('finds a configuration by its component and its name together', () => {
    expect(filterNav(GROUPS, 'badge icon')[0].components[0].configurations).toHaveLength(1)
  })

  it('leaves out a group with no match', () => {
    expect(filterNav(GROUPS, 'text').map((g) => g.slug)).toEqual(['form', 'display'])
    expect(filterNav(GROUPS, 'nothing like it')).toEqual([])
  })
})

describe('bestMatch', () => {
  it('prefers the exact name, then a name that starts with the search, then the first match', () => {
    expect(bestMatch(GROUPS, 'text')?.id).toBe('text')
    expect(bestMatch(GROUPS, 'date')?.id).toBe('datebadge')
    expect(bestMatch(GROUPS, 'area')?.id).toBe('fieldtextarea')
  })

  it('leads to the configuration when only it matches', () => {
    expect(bestMatch(GROUPS, 'with icon')?.id).toBe('badge-with-icon')
  })

  it('has no answer for an empty search or one with no match', () => {
    expect(bestMatch(GROUPS, '')).toBeNull()
    expect(bestMatch(GROUPS, 'nothing like it')).toBeNull()
  })
})
