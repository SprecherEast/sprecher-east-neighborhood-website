import { describe, expect, it } from 'vitest'

import { openedContainers, settledOpening } from './openingSettled.testkit'
import { endId } from './view'

/**
 * The real map's drill-down, from the snapshot of the scanner's graph (`openingView.fixture.json`, refreshed as
 * `openingSettled.testkit.ts` says): the names and the levels a reader meets.
 */
describe('the real map’s drill-down', () => {
  const { nodes, links } = settledOpening()

  it('names every domain apart from everything it holds', () => {
    for (const domain of nodes.filter((n) => n.level === 'module')) {
      const inside = nodes.filter((n) => n.level !== 'module' && n.module === domain.module)
      for (const n of inside)
        expect(n.label.toLowerCase(), domain.label).not.toBe(domain.label.toLowerCase())
    }
  })

  it('names every area apart from every other', () => {
    const areas = nodes.filter((n) => n.level === 'cluster').map((n) => n.label)
    expect(areas.filter((name, i) => areas.indexOf(name) !== i)).toEqual([])
  })

  it('shows no domain with a single child at the opening', () => {
    const children = new Map<string, number>()
    for (const l of links.filter((x) => x.tree))
      children.set(endId(l.source), (children.get(endId(l.source)) ?? 0) + 1)
    // a group whose only area is one document opens nothing (its details list the document): it has no child
    for (const d of nodes.filter((n) => n.level === 'module' && !n.collapsed))
      expect(children.get(d.id) ?? 0, d.label).not.toBe(1)
  })

  it.each(['none', 'all'] as const)(
    'shows no container with a single child, opened all the way (tables and endpoints: %s)',
    (reveal) => {
      const counts = openedContainers()[reveal]
      expect(Object.keys(counts).length).toBeGreaterThan(10)
      expect(Object.entries(counts).filter(([, n]) => n === 1)).toEqual([])
    },
  )

  it('counts on a group’s Size tile the parts its areas count, lists what it draws itself, and names every link row', () => {
    // one level at a time (#1753): an open area draws its top level, so a group's count is what its areas count
    const { groups, areas: areaParts } = openedContainers()
    expect(Object.keys(groups)).toHaveLength(8)
    for (const [key, facts] of Object.entries(groups)) {
      for (const name of facts.links) expect(name, key).not.toBe('')
      const group = nodes.find((n) => n.id === `m:${key}`)
      const under = nodes.filter(
        (n) => n.module === key && (n.level === 'cluster' || n.parent === `m:${key}`),
      )
      const expected =
        under.length === 0
          ? group?.size
          : under.reduce((sum, n) => sum + (areaParts[n.cluster] ?? 0), 0)
      expect(facts.parts, key).toBe(expected)
      // the list holds the parts drawn straight under the group: a lifted area's one
      const lifted = under.filter((n) => n.level === 'part').length
      if (under.length > 0) expect(facts.listed, key).toBe(lifted)
    }
  })

  it('counts the same parts on a closed area’s badge (and hover card) as in its details', () => {
    const { areas } = openedContainers()
    const closed = nodes.filter((n) => n.level === 'cluster' && n.collapsed)
    expect(closed.length).toBeGreaterThan(10)
    for (const area of closed) expect(area.size, area.label).toBe(areas[area.cluster])
  })
})
