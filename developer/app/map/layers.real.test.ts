import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { buildLayerIndex } from './layers'
import { buildModel } from './model'
import type { MapGraph } from './types'

/**
 * MOCKUP (#1708): every number the two layers show, checked against the scanner's graph by a count of its own (the
 * findings' `group`, `area`, `generated` and `target` fields, read straight from the file), so the map can never drop
 * or misfile a break. Skipped where the graph has not been built (`npm run knowledge:map`).
 */
const file = join(process.cwd(), 'docs/knowledge/graph.json')
const graph: MapGraph | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null

describe.skipIf(!graph)('the two layers’ numbers on the real graph', () => {
  const g = graph as MapGraph
  const model = buildModel(g)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const index = buildLayerIndex(model, clusters, tree)
  const all = g.findings ?? []
  const work = all.filter((f) => !f.generated && f.target !== 'server-only')
  const report: string[] = []

  it('totals the scanner’s breaks, places and files without the parts counted apart', () => {
    const root = index.countsOf('root')
    report.push(
      `root: ${root.breaks} breaks (scanner ${work.length}), ${root.places} places, ${root.files} files, ` +
        `${root.apart} not in the total (scanner ${all.length - work.length}), ${root.ports} ports to build`,
    )
    expect(root.breaks).toBe(work.length)
    expect(root.places).toBe(new Set(work.map((f) => f.place)).size)
    expect(root.files).toBe(new Set(work.map((f) => f.file)).size)
    expect(root.apart).toBe(all.length - work.length)
    expect(root.ports).toBe((g.targets ?? []).filter((t) => !t.exists).length)
  })

  it('gives every group its own breaks, and the groups add up to the total', () => {
    let sum = 0
    for (const domain of tree.domains) {
      const mine = work.filter((f) => f.group === domain.key).length
      const shown = index.countsOf(`m:${domain.key}`).breaks
      report.push(`group ${domain.label}: ${shown} (scanner ${mine})`)
      expect(shown, domain.label).toBe(mine)
      sum += shown
    }
    report.push(`groups together: ${sum} (scanner ${work.length})`)
    expect(sum).toBe(work.length)
  })

  it('gives every business area its own breaks', () => {
    for (const key of new Set(work.filter((f) => f.group === 'business').map((f) => f.area))) {
      const mine = work.filter((f) => f.group === 'business' && f.area === key).length
      const shown = index.countsOf(`c:module:${key}`).breaks
      report.push(`area ${key}: ${shown} (scanner ${mine})`)
      expect(shown, String(key)).toBe(mine)
    }
  })

  it('lists, under a rule’s row, exactly the rule’s breaks, so the rows add up to the heading', () => {
    const rows = new Map<string, number>()
    for (const f of index
      .findingsFor('m:business')
      .filter((x) => !x.generated && x.target !== 'server-only'))
      rows.set(f.rule, (rows.get(f.rule) ?? 0) + 1)
    const sum = [...rows.values()].reduce((a, b) => a + b, 0)
    report.push(
      `business rule rows add up to ${sum}; heading ${index.countsOf('m:business').breaks}`,
    )
    expect(sum).toBe(index.countsOf('m:business').breaks)
    console.log(['', 'Layer numbers against docs/knowledge/graph.json:', ...report].join('\n'))
  })
})
