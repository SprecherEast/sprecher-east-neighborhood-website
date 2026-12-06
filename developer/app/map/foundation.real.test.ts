import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy, domainsToAreas } from './domains'
import { FOUNDATION_ID, foundationOf } from './foundation'
import { defaultLayers } from './mapState'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import type { MapGraph } from './types'
import { buildView, endId } from './view'

/**
 * The foundation on the real graph (the owner's decision of 2026-12-06 on #1753): React and Next.js are in it, a
 * library used by under half of the areas is not, and no line is drawn to it. Skipped where the graph has not been
 * built (`npm run knowledge:map`).
 */
const file = join(process.cwd(), 'docs/knowledge/graph.json')
const graph: MapGraph | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null

describe.skipIf(!graph)('the foundation, on the real graph', () => {
  const model = buildModel(graph as MapGraph)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const f = foundationOf(model)
  const names = f.members.map((p) => model.nodes[p].name)

  it('holds React and Next.js, read from who uses them', () => {
    expect(names).toEqual(expect.arrayContaining(['react', 'next']))
    for (const p of f.members) expect(f.areasOf(p).length).toBeGreaterThan(f.areaCount / 2)
    expect(names).not.toContain('zod')
  })

  it('draws no line to it, whatever is open', () => {
    const v = buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: new Set(tree.domains.map((d) => d.key)),
      open: new Set(clusters.list.map((c) => c.key)),
      hidden: new Set(),
      layersOn: defaultLayers(model),
      reveal: REVEAL_NONE,
    })
    expect(v.nodes.some((n) => n.id === FOUNDATION_ID)).toBe(true)
    const ends = v.links.filter((l) => !l.tree).flatMap((l) => [endId(l.source), endId(l.target)])
    expect(ends).not.toContain(FOUNDATION_ID)
    const opening = buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: domainsToAreas(tree),
      open: new Set(),
      hidden: new Set(),
      layersOn: defaultLayers(model),
      reveal: REVEAL_NONE,
    })
    expect(opening.nodes.length).toBeGreaterThan(8)
  })
})
