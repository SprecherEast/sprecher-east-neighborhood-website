import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { VIEW_CAP } from './disclosure'
import { buildHierarchy, partsOf } from './domains'
import { buildLayerIndex } from './layers'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import type { MapGraph } from './types'
import { buildView, endId, type View } from './view'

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

  it('counts every part by its own files only: the parts of an area add up to the area, the rest said apart', () => {
    const isWork = (f: (typeof all)[number]) => !f.generated && f.target !== 'server-only'
    const areaOf = (f: (typeof all)[number]) =>
      f.area
        ? f.group === 'business'
          ? `module:${f.area}`
          : `platform-area:${f.area}`
        : `group:${f.group}`
    const areas = new Set(work.map(areaOf))
    let partsTotal = 0
    for (const key of areas) {
      const mine = work.filter((f) => areaOf(f) === key)
      // a group's breaks outside any area (the app shell's) belong to the parts of that group's own areas
      const group = key.startsWith('group:') ? key.slice(6) : null
      const keys = group ? (tree.domains.find((d) => d.key === group)?.clusters ?? []) : [key]
      const members = keys.flatMap((k) => [
        ...(clusters.byKey.get(k)?.members ?? []),
        ...(clusters.ports.get(k) ?? []),
      ])
      const inArea = (o: number) => keys.includes(clusters.clusterOf[o])
      const byParts = members.reduce(
        (sum, p) =>
          sum + index.findingsFor(`p${p}`).filter((f) => isWork(f) && areaOf(f) === key).length,
        0,
      )
      const owned = mine.filter((f) => {
        const o = index.owners.get(f)
        return o !== undefined && inArea(o)
      })
      const outside = mine.length - owned.length
      const layers = members
        .filter((p) => index.countsOf(`p${p}`).breaks > 0)
        .map((p) => `${model.nodes[p].name} ${index.countsOf(`p${p}`).breaks}`)
      report.push(
        `area ${key}: ${mine.length} = ${byParts} in its parts + ${outside} outside any part` +
          (layers.length ? ` (${layers.join(', ')})` : ''),
      )
      expect(byParts, key).toBe(owned.length)
      expect(byParts + outside, key).toBe(mine.length)
      partsTotal += byParts
    }
    // no break is counted on two parts, and none on a port or a block
    const allParts = model.nodes.reduce((sum, _, p) => sum + index.countsOf(`p${p}`).breaks, 0)
    const ownedAll = work.filter((f) => index.owners.has(f)).length
    report.push(
      `all parts together: ${allParts} (owned breaks ${ownedAll}; ${work.length - ownedAll} outside any part)`,
    )
    expect(allParts).toBe(ownedAll)
    expect(allParts).toBeLessThanOrEqual(work.length)
    for (const [p, n] of model.nodes.entries())
      if (['port', 'block', 'screen', 'collection'].includes(n.type))
        expect(index.countsOf(`p${p}`).breaks, n.id).toBe(0)
    void partsTotal
    void isWork
  })

  // MOCKUP (#1708, the owner's decision of 2026-12-06 on #1753): one level at a time, at most about a dozen nodes
  const domainKeys = new Set(tree.domains.map((d) => d.key))
  const viewOf = (open: string[], partsOpen: number[] = [], layers = ['structure', 'to-remove']) =>
    buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: domainKeys,
      open: new Set(open),
      hidden: new Set(),
      layersOn: new Set(layers),
      reveal: REVEAL_NONE,
      partsOpen: new Set(partsOpen),
      layers: index,
    })
  /** How many nodes each drawn node opened onto the map: its children along the drill-down's own lines. */
  const opened = (v: View) => {
    const out = new Map<string, number>()
    for (const l of v.links)
      if (l.tree) out.set(endId(l.source), (out.get(endId(l.source)) ?? 0) + 1)
    return out
  }
  const areaKeys = clusters.list.map((c) => c.key).filter((k) => tree.domainOf.has(k))

  it('never shows more than about a dozen nodes for one opened node, on any area, opened all the way down', () => {
    let largest = { at: '', n: 0 }
    for (const key of areaKeys) {
      // the area opened, then every part inside it opened as well: each open node still opens at most the cap
      for (const partsOpen of [[], partsOf(clusters, tree, key)]) {
        const v = viewOf([key], partsOpen)
        for (const [at, n] of opened(v)) {
          expect(n, `${at} opened in ${key}`).toBeLessThanOrEqual(VIEW_CAP)
          if (n > largest.n) largest = { at: `${at} (${key})`, n }
        }
        // a note's sections and a category's libraries are listed, never drawn
        for (const n of v.nodes)
          expect(['business-rule', 'library'], n.id).not.toContain(n.type ?? '')
      }
    }
    report.push(`largest opened view: ${largest.n} nodes, at ${largest.at} (cap ${VIEW_CAP})`)
    const accounts = viewOf(['module:accounts'])
    const inAccounts = accounts.nodes.filter(
      (n) => n.level === 'part' && n.cluster === 'module:accounts',
    )
    report.push(
      `Accounts opened: ${inAccounts.map((n) => `${n.label}${n.collapsed ? ` [${n.size}]` : ''}`).join(', ')}`,
    )
  })

  it('draws one node per library category, the categories past the cap folded into one named group', () => {
    const libraries = tree.domains.find((d) => d.clusters.includes('group:libraries'))
    const v = viewOf([])
    const drawn = v.nodes.filter((n) => n.cluster === 'group:libraries' && n.level === 'part')
    const categories = model.nodes.filter((n) => n.id.startsWith('group:libraries/')).length
    const covered = new Set(drawn.flatMap((n) => n.covers ?? []))
    report.push(
      `Libraries opened (${libraries?.label}): ${drawn.length} nodes for ${categories} categories: ` +
        drawn.map((n) => `${n.label} [${n.size}]`).join(', '),
    )
    expect(drawn.length).toBeLessThanOrEqual(VIEW_CAP)
    for (const [p, n] of model.nodes.entries())
      if (n.id.startsWith('group:libraries/')) expect(covered.has(p), n.id).toBe(true)
  })

  it('gives a folded node one badge for all it stands for, so an open area’s nodes add up to its parts', () => {
    for (const key of areaKeys) {
      const v = viewOf([key])
      const own = partsOf(clusters, tree, key).reduce(
        (sum, p) => sum + index.countsOf(`p${p}`).breaks,
        0,
      )
      const shown = v.nodes
        .filter((n) => n.level === 'part' && n.cluster === key)
        .reduce((sum, n) => sum + (n.removes ?? 0), 0)
      if (own > 0)
        report.push(`area ${key} opened: badges add up to ${shown} (its parts own ${own})`)
      expect(shown, key).toBe(own)
    }
  })

  it('draws a line to remove only between drawn nodes, one line for each drawn pair, with its count', () => {
    for (const key of ['module:accounts', 'module:agents', 'platform-area:ui']) {
      const v = viewOf([key])
      const ids = new Set(v.nodes.map((n) => n.id))
      const lines = v.links.filter((l) => l.layer === 'to-remove')
      const pairs = new Set(lines.map((l) => [endId(l.source), endId(l.target)].sort().join('|')))
      for (const l of lines) {
        expect(ids.has(endId(l.source)), l.key).toBe(true)
        expect(ids.has(endId(l.target)), l.key).toBe(true)
      }
      expect(pairs.size, key).toBe(lines.length)
      report.push(
        `${key} opened, To remove on: ${lines.length} lines standing for ${lines.reduce((s, l) => s + l.count, 0)} connections`,
      )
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
