import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { areaTree, VIEW_CAP } from './disclosure'
import { buildHierarchy, partsOf } from './domains'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import type { MapGraph } from './types'
import { buildView, endId, type View } from './view'

/**
 * One level at a time (the owner's decision of 2026-12-06 on #1753) on the real graph: no opened node
 * shows more than about a dozen nodes, every part is reached by opening nodes alone, a part picked in a list opens
 * the way to it, and every library category is on the map. Skipped where the graph has not been built.
 */
const file = join(process.cwd(), 'docs/knowledge/graph.json')
const graph: MapGraph | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null

describe.skipIf(!graph)('one level at a time, on the real graph', () => {
  const model = buildModel(graph as MapGraph)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const domainKeys = new Set(tree.domains.map((d) => d.key))
  const viewOf = (open: string[], partsOpen: number[] = [], foldsOpen: string[] = []) =>
    buildView(model, clusters, tree, {
      foldsOpen: new Set(foldsOpen),
      rootOpen: true,
      modulesOpen: domainKeys,
      open: new Set(open),
      hidden: new Set(),
      layersOn: new Set(['structure']),
      reveal: REVEAL_NONE,
      partsOpen: new Set(partsOpen),
    })
  /** How many nodes each drawn node opened onto the map: its children along the drill-down's own lines. */
  const opened = (v: View) => {
    const out = new Map<string, number>()
    for (const l of v.links)
      if (l.tree) out.set(endId(l.source), (out.get(endId(l.source)) ?? 0) + 1)
    return out
  }
  const areaKeys = clusters.list.map((c) => c.key).filter((k) => tree.domainOf.has(k))

  /** An area opened all the way down by clicks alone: every part and every folded group opened, until nothing more opens. */
  const fullyOpened = (key: string) => {
    const parts = partsOf(clusters, tree, key)
    let folds: string[] = []
    for (;;) {
      const v = viewOf([key], parts, folds)
      const more = v.nodes
        .filter((n) => n.id.startsWith('f:') && !folds.includes(n.id))
        .map((n) => n.id)
      if (more.length === 0) return v
      folds = [...folds, ...more]
    }
  }

  it('never shows more than about a dozen nodes for one opened node, on any area, opened all the way down', () => {
    for (const key of areaKeys) {
      // the area opened, then every part and folded group inside it opened as well: each still opens at most the cap
      for (const v of [viewOf([key]), fullyOpened(key)]) {
        for (const [at, n] of opened(v))
          expect(n, `${at} opened in ${key}`).toBeLessThanOrEqual(VIEW_CAP)
        // a note's sections and a category's libraries are listed, never drawn
        for (const n of v.nodes)
          expect(['business-rule', 'library'], n.id).not.toContain(n.type ?? '')
      }
    }
  })

  it('reaches every part of every area by opening nodes alone (parts and folded groups), never past the cap', () => {
    for (const key of areaKeys) {
      const v = fullyOpened(key)
      const drawn = new Set(v.nodes.map((n) => n.id))
      const t = areaTree(model, clusters, tree, key, REVEAL_NONE)
      // a group whose only area is one document draws none: the group itself lists the document's sections
      const leaf = tree.folded.has(key) && tree.lifted.has(key)
      for (const p of t.parts)
        expect(leaf || drawn.has(`p${p}`), `${model.nodes[p].id} in ${key}`).toBe(true)
      for (const [at, n] of opened(v)) expect(n, `${at} in ${key}`).toBeLessThanOrEqual(VIEW_CAP)
    }
  })

  it('opens the way to a part picked in a list: its folded group opens, and the part still opens', () => {
    const closed = viewOf(['platform-area:ui'])
    const fold = closed.nodes.find((n) => n.id.startsWith('f:') && n.members?.length)
    const member = fold?.members?.find((m) => model.children[m].length > 0) ?? -1
    expect(member).toBeGreaterThanOrEqual(0)
    const picked = buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: domainKeys,
      open: new Set(['platform-area:ui']),
      hidden: new Set(),
      layersOn: new Set(['structure']),
      reveal: REVEAL_NONE,
      extra: new Set([member]),
    })
    const drawnFold = picked.nodes.find((n) => n.id === fold?.id)
    const drawnMember = picked.nodes.find((n) => n.id === `p${member}`)
    expect(drawnFold?.collapsed).toBe(false)
    expect(drawnMember?.opens).toBe(true)
    expect(drawnMember?.parent).toBe(fold?.id)
  })

  it('draws one node per library category, the categories past the cap folded into one named group', () => {
    const v = viewOf([])
    const drawn = v.nodes.filter((n) => n.cluster === 'group:libraries' && n.level === 'part')
    const covered = new Set(drawn.flatMap((n) => n.covers ?? []))
    expect(drawn.length).toBeLessThanOrEqual(VIEW_CAP)
    for (const [p, n] of model.nodes.entries())
      if (n.id.startsWith('group:libraries/')) expect(covered.has(p), n.id).toBe(true)
  })
})
