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
    for (const d of nodes.filter((n) => n.level === 'module' && !n.collapsed))
      expect(children.get(d.id), d.label).toBeGreaterThan(1)
  })

  it.each(['none', 'all'] as const)(
    'shows no container with a single child, opened all the way (tables and endpoints: %s)',
    (reveal) => {
      const counts = openedContainers()[reveal]
      expect(Object.keys(counts).length).toBeGreaterThan(10)
      expect(Object.entries(counts).filter(([, n]) => n === 1)).toEqual([])
    },
  )

  it('counts the same parts on a group’s Size tile, in its list and on the map, and names every link row', () => {
    const { all, groups } = openedContainers()
    // what an area shows opened with tables and endpoints on, by its id
    const shown = new Map(Object.entries(all).map(([id, n]) => [id.split(' ')[0], n]))
    expect(Object.keys(groups)).toHaveLength(8)
    for (const [key, facts] of Object.entries(groups)) {
      for (const name of facts.links) expect(name, key).not.toBe('')
      const group = nodes.find((n) => n.id === `m:${key}`)
      const areas = nodes.filter((n) => n.level === 'cluster' && n.module === key)
      const lifted = nodes.filter((n) => n.parent === `m:${key}`)
      const drawn = group?.collapsed
        ? group.size
        : areas.reduce((sum, a) => sum + (shown.get(a.id) ?? 0), 0) + lifted.length
      expect(facts.parts, key).toBe(drawn)
      // the list holds the parts drawn straight under the group: all of a folded one's, a lifted area's one
      expect(facts.listed, key).toBe(group?.collapsed ? facts.parts : lifted.length)
    }
  })

  it('counts the same parts on a closed area’s badge (and hover card) as in its details', () => {
    const { areas } = openedContainers()
    const closed = nodes.filter((n) => n.level === 'cluster' && n.collapsed)
    expect(closed.length).toBeGreaterThan(10)
    for (const area of closed) expect(area.size, area.label).toBe(areas[area.cluster])
  })
})
