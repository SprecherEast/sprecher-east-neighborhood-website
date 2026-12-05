import { describe, expect, it } from 'vitest'

import { fitView, freeRoom, type Rect } from './fitView'
import { fitNode } from './graph2dHandle'
import { MIN_ZOOM } from './graph2dHandle'
import { badgeHits, insideRoom, obbOverlaps, type Oriented } from './labelPlace'
import { EDGE_MARGIN, NAME_GAP, placeLabels } from './labelPlacing'
import { nameBox, parentsOf } from './labels2d'
import { settledOpening } from './openingSettled.testkit'
import { palette } from './paint2d.testkit'
import { clearOfFade } from './roomNow'
import type { ViewNode } from './view'

const { nodes, links } = settledOpening()
const parentOf = parentsOf(nodes, links)
const look = { palette, areas: ['#336699'], focus: null, selected: null }
// a name is about 0.58 of its size wide per letter in the map's font (measured on the page: 0.52 to 0.63)
const measure = (_n: unknown, size: number, text: string) => text.length * size * 0.58
const hubs = nodes.filter((n) => n.level === 'root' || n.level === 'module')

/** A placed name's box grown by the gap it kept (`NAME_GAP`, in ems of its own size). */
function grownOf(l: { box: Oriented; lines: string[] }): Oriented {
  const em = l.box.h / l.lines.length / 1.2
  return {
    ...l.box,
    w: l.box.w + 2 * NAME_GAP.along * em - 1e-6,
    h: l.box.h + 2 * NAME_GAP.across * em - 1e-6,
  }
}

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
 * The real opening on a phone, as the page lays it out (measured in a browser): the drawing, the folded controls at
 * the top and the overview at the bottom right. The camera fits the view with the names that always show into the
 * free room, and the names are then placed inside that room.
 */
describe.each([
  [
    '320 by 640',
    { x: 0, y: 0, w: 320, h: 608 },
    [
      { x: 8, y: 8, w: 304, h: 219 },
      { x: 140, y: 459, w: 164, h: 133 },
    ],
  ],
  [
    '390 by 844',
    { x: 0, y: 0, w: 390, h: 812 },
    [
      { x: 8, y: 8, w: 374, h: 201 },
      { x: 210, y: 663, w: 164, h: 133 },
    ],
  ],
  [
    '430 by 932',
    { x: 0, y: 0, w: 430, h: 900 },
    [
      { x: 8, y: 8, w: 414, h: 201 },
      { x: 250, y: 751, w: 164, h: 133 },
    ],
  ],
])('the real opening on a phone, %s', (_name, drawing: Rect, overlays: Rect[]) => {
  // as the page reads it (`freeRoomNow`): clear of the panels and of the drawing's faded sides
  const free = clearOfFade(freeRoom(drawing, overlays), drawing.w)
  const view = fitView(
    nodes.map((n) => fitNode(n, (x) => nameBox(x, (line, size) => measure(x, size, line)))),
    free,
    drawing.w,
    drawing.h,
    { minZoom: MIN_ZOOM, maxZoom: 1 },
  )
  if (!view) throw new Error('the opening has nodes to fit')
  const toWorld = (sx: number, sy: number) => ({
    x: (sx - drawing.w / 2) / view.k + view.x,
    y: (sy - drawing.h / 2) / view.k + view.y,
  })
  const [a, b] = [toWorld(free.x, free.y), toWorld(free.x + free.w, free.y + free.h)]
  const room = { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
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

  it('keeps an em between two names along their line and a quarter em across, so no two read as one', () => {
    for (const a of placed)
      for (const b of placed) {
        if (a === b) continue
        // the later of the two kept the gap from the earlier, so one of the two ways round holds
        const apart = !obbOverlaps(grownOf(a), b.box) || !obbOverlaps(grownOf(b), a.box)
        expect(apart, `${a.text} and ${b.text}`).toBe(true)
      }
  })

  it('keeps every name inside the free room, a margin from its edges: under no panel and inside the screen', () => {
    const m = EDGE_MARGIN / view.k
    const inner = { x0: room.x0 + m, y0: room.y0 + m, x1: room.x1 - m, y1: room.y1 - m }
    for (const label of placed) expect(insideRoom(label.box, inner), label.text).toBe(true)
  })

  it('names no node that lies outside the free room', () => {
    for (const label of placed) {
      const { x = 0, y = 0 } = label.node
      expect(x >= room.x0 && x <= room.x1 && y >= room.y0 && y <= room.y1, label.text).toBe(true)
    }
  })

  it('sets each area’s name nearer its own node than any other area’s or hub', () => {
    const owners = nodes.filter((n) => n.level !== 'part')
    for (const label of placed.filter((p) => p.node.level === 'cluster')) {
      const nearest = [...owners].sort((x, y) => gap(label.box, x) - gap(label.box, y))[0]
      expect(gap(label.box, nearest), label.text).toBeGreaterThanOrEqual(
        gap(label.box, label.node) - 1e-6,
      )
    }
  })

  it('sets each domain’s name next to its own node, nearer to it than to the centre or any other domain', () => {
    for (const label of domains) {
      const nearest = [...hubs].sort((x, y) => gap(label.box, x) - gap(label.box, y))[0]
      expect(nearest.id, label.text).toBe(label.node.id)
    }
  })
})
