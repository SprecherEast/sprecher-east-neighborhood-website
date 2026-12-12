import { describe, expect, it } from 'vitest'

import { badgeHits, type Oriented } from './labelPlace'
import { placeLabels } from './labelPlacing'
import { parentsOf } from './labels2d'
import { expectClear, look, measure, PHONES, phoneOpening } from './labels2d.phone.testkit'
import { settledOpening } from './openingSettled.testkit'
import type { Rect } from './fitView'
import type { ViewNode } from './view'

const { nodes, links } = settledOpening()
const parentOf = parentsOf(nodes, links)
const hubs = nodes.filter((n) => n.level === 'root' || n.level === 'module')

/** How far a box is from a node's disc, in world units: 0 where they touch. */
function gap(box: Oriented, n: ViewNode) {
  let [lo, hi] = [0, 10_000]
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (badgeHits(box, { x: n.x ?? 0, y: n.y ?? 0, r: n.radius + mid })) hi = mid
    else lo = mid
  }
  return lo
}

/**
 * The real opening on a phone, as the page lays it out (`PHONES`). The camera fits the view with the names that
 * always show into the free room, and the names are then placed inside that room.
 */
describe.each(PHONES)(
  'the real opening on a phone, %s',
  (_name, drawing: Rect, overlays: Rect[]) => {
    const { view, room } = phoneOpening(nodes, drawing, overlays)
    const placed = placeLabels(
      nodes,
      view.k,
      look as never,
      { dim: () => 1, ap: () => 1, degree: () => 1, parentOf, room },
      measure,
    )
    const domains = placed.filter((p) => p.node.level === 'module')

    it('places every domain’s name, and the centre’s level wherever it is placed', () => {
      const centre = placed.find((p) => p.node.level === 'root')
      if (centre) expect(centre.box.angle).toBe(0)
      expect(domains.map((p) => p.node.label).sort()).toEqual(
        nodes
          .filter((n) => n.level === 'module')
          .map((n) => n.label)
          .sort(),
      )
    })

    it('keeps an em between names along their line and a quarter em across, inside the free room, a margin from its edges', () => {
      expectClear(placed, room, view.k)
    })

    it('names no node that lies outside the free room', () => {
      for (const label of placed) {
        const { x = 0, y = 0 } = label.node
        expect(x >= room.x0 && x <= room.x1 && y >= room.y0 && y <= room.y1, label.text).toBe(true)
      }
    })

    it('sets each area’s name nearer its own node than any other area’s or hub', () => {
      const owners = nodes.filter((n) => n.level !== 'part')
      for (const label of placed.filter((p) => p.node.level === 'cluster' && !p.leader)) {
        const nearest = [...owners].sort((x, y) => gap(label.box, x) - gap(label.box, y))[0]
        expect(gap(label.box, nearest), label.text).toBeGreaterThanOrEqual(
          gap(label.box, label.node) - 1e-6,
        )
      }
    })

    it('sets each domain’s name by its own node, nearer to it than to the centre or any other domain, unless a line leads to it', () => {
      for (const label of domains.filter((p) => !p.leader)) {
        const nearest = [...hubs].sort((x, y) => gap(label.box, x) - gap(label.box, y))[0]
        expect(nearest.id, label.text).toBe(label.node.id)
      }
    })
  },
)
