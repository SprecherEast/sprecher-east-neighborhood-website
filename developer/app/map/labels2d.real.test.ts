import { describe, expect, it } from 'vitest'

import { badgeHits, MAX_TILT, obbOverlaps } from './labelPlace'
import { placeLabels } from './labelPlacing'
import { parentsOf } from './labels2d'
import { badgeCentre, badgeRadius } from './nodeSpec'
import { settledOpening } from './openingSettled.testkit'
import { palette } from './paint2d.testkit'
import { endId } from './view'

const { nodes, links } = settledOpening()
const parentOf = parentsOf(nodes, links)
const look = { palette, areas: ['#336699'], focus: null, selected: null }
// a name is about 0.58 of its size wide per letter, in the map's font
const measure = (_n: unknown, size: number, text: string) => text.length * size * 0.58

/** The zoom that fits the whole opening view in a window, as the camera does (less 120 across and 140 down). */
function fitZoom(width: number, height: number) {
  const xs = nodes.map((n) => n.x ?? 0)
  const ys = nodes.map((n) => n.y ?? 0)
  const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]
  return Math.min((width - 120) / w, (height - 140) / h)
}

describe.each([
  ['a phone, 390 by 844', 390, 844],
  ['a desktop, 1440 by 900 with the controls open', 1440 - 362, 900 - 32],
])('the names on the real opening view on %s', (_name, width, height) => {
  const fit = fitZoom(width, height)

  it.each([1, 1.5, 2.5])(
    'overlap nowhere, counting tilted boxes and badges, at %s times the fit',
    (times) => {
      const k = fit * times
      const placed = placeLabels(
        nodes,
        k,
        look as never,
        { dim: () => 1, ap: () => 1, degree: () => 1, parentOf },
        measure,
      )
      expect(placed.length).toBeGreaterThan(0)
      for (let i = 0; i < placed.length; i++)
        for (let j = i + 1; j < placed.length; j++)
          expect(
            obbOverlaps(placed[i].box, placed[j].box),
            `${placed[i].text} and ${placed[j].text}`,
          ).toBe(false)
      const badgesOf = (levels: string[]) =>
        nodes
          .filter((n) => n.collapsed && levels.includes(n.level))
          .map((n) => ({ ...badgeCentre(n.x ?? 0, n.y ?? 0, n.radius), r: badgeRadius(k) }))
      // the centre's and the domains' names may cover an area's count, never a domain's
      for (const label of placed) {
        const hub = label.node.level === 'root' || label.node.level === 'module'
        for (const badge of badgesOf(hub ? ['module'] : ['module', 'cluster']))
          expect(badgeHits(label.box, badge), label.text).toBe(false)
      }
      for (const label of placed)
        expect(Math.abs(label.box.angle)).toBeLessThanOrEqual(MAX_TILT + 1e-9)
    },
  )

  it('names the centre and every domain at the fit, tilting or moving them clear of the rest', () => {
    const placed = placeLabels(
      nodes,
      fit,
      look as never,
      { dim: () => 1, ap: () => 1, degree: () => 1, parentOf },
      measure,
    )
    const names = new Set(placed.map((p) => p.node.id))
    for (const n of nodes.filter((x) => x.level === 'root' || x.level === 'module'))
      expect(names.has(n.id), n.label).toBe(true)
  })
})

describe('the opening view', () => {
  it('has a parent for every node but the centre', () => {
    expect(links.some((l) => l.tree)).toBe(true)
    expect(endId(links[0].source)).toBeTruthy()
    expect(nodes.filter((n) => !parentOf(n.id)).map((n) => n.level)).toEqual(['root'])
  })
})
