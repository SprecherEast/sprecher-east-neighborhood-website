import { describe, expect, it } from 'vitest'

import { labelPriority, PART_LABEL_ZOOM, placeLabels } from './labelPlan'
import type { ViewNode } from './view'

const node = (id: string, part: number, size = 1): ViewNode => ({
  id,
  part,
  cluster: 'k',
  label: id,
  kind: 'data',
  tone: 'chart-1',
  size,
  radius: 6,
})
const focus = { nodes: new Set(['a', 'b']), links: new Set<string>() }

describe('labelPriority', () => {
  it('names the selected part first, then the clusters, then the neighbours in focus', () => {
    const selected = labelPriority(node('a', 1), focus, 'a', 1) ?? 0
    const neighbour = labelPriority(node('b', 2), focus, 'a', 1) ?? 0
    const cluster = labelPriority(node('c:x', -1, 9), null, null, 1) ?? 0
    expect(selected).toBeGreaterThan(cluster)
    expect(cluster).toBeGreaterThan(neighbour)
  })

  it('never names a faded node, and names the parts of an open cluster only close up', () => {
    expect(labelPriority(node('z', 3), focus, 'a', 5)).toBeNull()
    expect(labelPriority(node('p', 3), null, null, 1)).toBeNull()
    expect(labelPriority(node('p', 3), null, null, PART_LABEL_ZOOM)).not.toBeNull()
  })
})

describe('placeLabels', () => {
  it('keeps the more important of two names that would overlap', () => {
    const shown = placeLabels(
      [
        { id: 'low', priority: 1, box: { x: 0, y: 0, w: 10, h: 4 } },
        { id: 'high', priority: 9, box: { x: 5, y: 1, w: 10, h: 4 } },
        { id: 'apart', priority: 1, box: { x: 40, y: 0, w: 10, h: 4 } },
      ],
      [],
    )
    expect([...shown].sort()).toEqual(['apart', 'high'])
  })

  it('never puts a name over another node, only over its own', () => {
    const box = { x: 0, y: 0, w: 10, h: 4 }
    expect(placeLabels([{ id: 'a', priority: 1, box }], [{ id: 'a', ...box }]).has('a')).toBe(true)
    const top = { id: 'top', priority: 9, box: { x: 50, y: 0, w: 10, h: 4 } }
    expect(placeLabels([top, { id: 'a', priority: 1, box }], [{ id: 'b', ...box }]).has('a')).toBe(
      false,
    )
  })

  it('always names the most important one, even with no free room', () => {
    const box = { x: 0, y: 0, w: 10, h: 4 }
    expect(placeLabels([{ id: 'a', priority: 1, box }], [{ id: 'b', ...box }]).has('a')).toBe(true)
  })
})
