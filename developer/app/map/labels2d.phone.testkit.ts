import { expect } from 'vitest'

import { fitView, freeRoom, type Rect } from './fitView'
import { fitNode, MIN_ZOOM } from './graph2dHandle'
import {
  distanceToBox,
  insideRoom,
  leaderCrosses,
  leaderDistance,
  leadersCross,
  obbOverlaps,
  type Oriented,
} from './labelPlace'
import { EDGE_MARGIN, HUB_CLEARANCE, NAME_GAP, type PlacedLabel } from './labelPlacing'
import { badgeCentre, badgeRadius } from './nodeSpec'
import { nameBox } from './labels2d'
import { palette } from './paint2d.testkit'
import { clearOfFade } from './roomNow'
import type { ViewNode } from './view'

/**
 * What the phone tests of the names share (`labels2d.phone.real.test.ts`, `labels2d.loads.real.test.ts`): the
 * phones as the page lays them out, measured in a browser (the drawing, the folded controls at the top and the
 * overview at the bottom right), the font's measure, and the checks every placing must pass.
 */
export const PHONES: [string, Rect, Rect[]][] = [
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
]

export const look = { palette, areas: ['#336699'], focus: null, selected: null }

/** A name is about 0.58 of its size wide per letter in the map's font (measured on the page: 0.52 to 0.63). */
export const measure = (_n: unknown, size: number, text: string) => text.length * size * 0.58

/** A placed name's box grown by the gap it kept (`NAME_GAP`, in ems of its own size). */
export function grownOf(l: { box: Oriented; lines: string[] }): Oriented {
  const em = l.box.h / l.lines.length / 1.2
  return {
    ...l.box,
    w: l.box.w + 2 * NAME_GAP.along * em - 1e-6,
    h: l.box.h + 2 * NAME_GAP.across * em - 1e-6,
  }
}

/** The free room of a `drawing`, in world units for the view `{ k, x, y }`. */
export function worldRoom(drawing: Rect, free: Rect, view: { k: number; x: number; y: number }) {
  const toWorld = (sx: number, sy: number) => ({
    x: (sx - drawing.w / 2) / view.k + view.x,
    y: (sy - drawing.h / 2) / view.k + view.y,
  })
  const [a, b] = [toWorld(free.x, free.y), toWorld(free.x + free.w, free.y + free.h)]
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }
}

/** The opening's camera on a phone: the view fitted with the names that always show into the free room. */
export function phoneOpening(nodes: readonly ViewNode[], drawing: Rect, overlays: Rect[]) {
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
  return { view, room: worldRoom(drawing, free, view) }
}

/** Every name inside the room's margin, none within another's gap, and no leader line through a name. */
export function expectClear(placed: PlacedLabel[], room: ReturnType<typeof worldRoom>, k: number) {
  const m = EDGE_MARGIN / k
  const inner = { x0: room.x0 + m, y0: room.y0 + m, x1: room.x1 - m, y1: room.y1 - m }
  for (const label of placed) expect(insideRoom(label.box, inner), label.text).toBe(true)
  for (const a of placed)
    for (const b of placed) {
      if (a === b) continue
      // the later of the two kept the gap from the earlier, so one of the two ways round holds
      const apart = !obbOverlaps(grownOf(a), b.box) || !obbOverlaps(grownOf(b), a.box)
      expect(apart, `${a.text} and ${b.text}`).toBe(true)
      if (a.leader)
        expect(leaderCrosses(a.leader, b.box), `${a.text}'s line over ${b.text}`).toBe(false)
    }
}

/** How far a name's box is from a node's edge, in world units. */
const edge = (l: PlacedLabel, n: ViewNode) =>
  Math.max(0, distanceToBox(l.box, n.x ?? 0, n.y ?? 0) - n.radius)

/**
 * Every group's name, led to or not, stands nearer its own node than the centre or any other group's; every leader
 * line keeps `HUB_CLEARANCE` from the centre and the other groups, clears every other count badge and crosses no
 * other leader line.
 */
export function expectOwned(placed: PlacedLabel[], nodes: readonly ViewNode[], k: number) {
  const hubs = nodes.filter((n) => n.level === 'root' || n.level === 'module')
  const badges = nodes
    .filter((n) => n.collapsed && n.level === 'module')
    .map((n) => ({ id: n.id, ...badgeCentre(n.x ?? 0, n.y ?? 0, n.radius), r: badgeRadius(k) }))
  for (const label of placed.filter((p) => p.node.level === 'module')) {
    const others = hubs.filter((h) => h !== label.node)
    for (const hub of others)
      expect(edge(label, hub), `${label.text} by ${hub.label}`).toBeGreaterThan(
        edge(label, label.node),
      )
    const line = label.leader
    if (!line) continue
    for (const hub of others)
      expect(
        leaderDistance(line, hub.x ?? 0, hub.y ?? 0),
        `${label.text}'s line by ${hub.label}`,
      ).toBeGreaterThan(hub.radius + HUB_CLEARANCE / k)
    for (const badge of badges.filter((b) => b.id !== label.node.id))
      expect(
        leaderDistance(line, badge.x, badge.y),
        `${label.text}'s line by a badge`,
      ).toBeGreaterThan(badge.r)
    for (const other of placed)
      if (other !== label && other.leader)
        expect(leadersCross(line, other.leader), `${label.text}'s and ${other.text}'s lines`).toBe(
          false,
        )
  }
}
