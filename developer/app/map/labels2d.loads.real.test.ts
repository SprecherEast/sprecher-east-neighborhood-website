import { describe, expect, it } from 'vitest'

import { freeRoom, type Rect } from './fitView'
import { focusOf } from './focus'
import { frameTarget } from './frameSelection'
import { framedNodes } from './framing'
import { placeLabels } from './labelPlacing'
import { parentsOf } from './labels2d'
import {
  expectClear,
  expectOwned,
  look,
  measure,
  PHONES,
  phoneOpening,
  worldRoom,
} from './labels2d.phone.testkit'
import { settledOpening } from './openingSettled.testkit'
import type { ViewLink, ViewNode } from './view'

/**
 * The page rolls its own dice, so the force layout differs on every load: what must hold on a phone is checked on
 * many settled layouts, not only the snapshot's (`labels2d.phone.real.test.ts`).
 */
const SEEDS = Array.from({ length: 12 }, (_, i) => (i + 1) * 7919)

const groupsOf = (all: readonly ViewNode[]) =>
  all
    .filter((n) => n.level === 'module')
    .map((n) => n.label)
    .sort()

describe.each(PHONES)('the opening on a phone, %s, on every load', (_name, drawing, overlays) => {
  it.each(SEEDS)(
    'names all eight groups, clear of each other and of the panels (layout %s)',
    (seed) => {
      const opening = settledOpening(seed)
      const { view, room } = phoneOpening(opening.nodes, drawing, overlays)
      const parentOf = parentsOf(opening.nodes, opening.links)
      const placed = placeLabels(
        opening.nodes,
        view.k,
        look as never,
        { dim: () => 1, ap: () => 1, degree: () => 1, parentOf, room },
        measure,
      )
      expect(groupsOf(placed.map((p) => p.node))).toEqual(groupsOf(opening.nodes))
      expectClear(placed, room, view.k)
      expectOwned(placed, opening.nodes, view.k)
    },
  )
})

/**
 * Governance picked on a 320 by 640 phone, as the page lays it out (measured in a browser): the drawing between the
 * controls sheet and the details sheet, the details covering its foot, and the camera framing the group with what it
 * opened (`frameTarget`).
 */
describe('Governance picked on a 320 by 640 phone, on every load', () => {
  const drawing: Rect = { x: 0, y: 0, w: 320, h: 246 }
  const overlays: Rect[] = [{ x: 8, y: 222, w: 304, h: 294 }]
  it.each(SEEDS)('names the group and every child it opened (layout %s)', (seed) => {
    const opening = settledOpening(seed)
    const links = opening.links as ViewLink[]
    const id = 'm:governance'
    const group = opening.nodes.find((n) => n.id === id)
    if (!group) throw new Error('the opening draws Governance')
    const framed = framedNodes(opening.nodes, links, id)
    const free = freeRoom(drawing, overlays)
    const others = opening.nodes.filter((n) => framed.has(n.id) && n.id !== id)
    const eye = frameTarget(group, others, free, drawing.w, drawing.h, 1)
    const room = worldRoom(drawing, free, eye)
    const parentOf = parentsOf(opening.nodes, links)
    const children = opening.nodes.filter((n) => parentOf(n.id)?.id === id)
    expect(children.map((n) => n.label).sort()).toEqual([
      'Claude Code setup notes',
      'Decision records',
      'Guidelines',
    ])
    const placed = placeLabels(
      opening.nodes,
      eye.k,
      { ...look, selected: id, focus: focusOf(links, id) } as never,
      { dim: () => 1, ap: () => 1, degree: () => 1, parentOf, room },
      measure,
    )
    const named = new Set(placed.map((p) => p.node.id))
    for (const n of [group, ...children]) expect(named.has(n.id), n.label).toBe(true)
    expectClear(placed, room, eye.k)
  })
})
