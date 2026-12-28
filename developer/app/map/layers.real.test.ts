import { expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy, partsOf } from './domains'
import { FOUNDATION_ID, foundationOf } from './foundation'
import { buildLayerIndex, groupFindings } from './layers'
import { buildModel } from './model'
import { describeOnRealGraph } from './realGraph.testkit'
import { REVEAL_NONE } from './reveal'
import type { MapFinding } from './types'
import { buildView, endId } from './view'

/**
 * Every number the two layers show, checked against the scanner's graph by a count of its own (the findings' `group`,
 * `area`, `location` and `quickFix`, read straight from the file), so the map can never drop or misfile a violation.
 * Skipped where the graph has not been built (`npm run knowledge:map`).
 */
describeOnRealGraph('the two layers’ numbers on the real graph', (g) => {
  const model = buildModel(g)
  const clusters = buildClusters(model)
  const tree = buildHierarchy(model, clusters)
  const index = buildLayerIndex(model, clusters, tree)
  const all = g.findings ?? []

  it('totals the scanner’s violations, locations, files and quick fixes, leaving none out', () => {
    const root = index.countsOf('root')
    expect(root.violations).toBe(all.length)
    expect(root.locations).toBe(new Set(all.map((f) => f.location)).size)
    expect(root.files).toBe(new Set(all.map((f) => f.file)).size)
    expect(root.quickFixes).toBe(all.filter((f) => f.quickFix).length)
    expect(root.ports).toBe((g.targets ?? []).filter((t) => !t.exists).length)
  })

  it('gives every group its own violations, and the groups add up to the total', () => {
    let sum = 0
    for (const domain of tree.domains) {
      const shown = index.countsOf(`m:${domain.key}`).violations
      expect(shown, domain.label).toBe(all.filter((f) => f.group === domain.key).length)
      sum += shown
    }
    expect(sum).toBe(all.length)
  })

  it('gives every business area its own violations', () => {
    for (const key of new Set(all.filter((f) => f.group === 'business').map((f) => f.area))) {
      const mine = all.filter((f) => f.group === 'business' && f.area === key).length
      expect(index.countsOf(`c:module:${key}`).violations, String(key)).toBe(mine)
    }
  })

  it('counts every part by its own files only: no violation on two parts, none on a port, block or screen', () => {
    const allParts = model.nodes.reduce((sum, _, p) => sum + index.countsOf(`p${p}`).violations, 0)
    expect(allParts).toBe(all.filter((f) => index.owners.has(f)).length)
    for (const [p, n] of model.nodes.entries())
      if (['port', 'block', 'screen', 'collection'].includes(n.type))
        expect(index.countsOf(`p${p}`).violations, n.id).toBe(0)
  })

  const domainKeys = new Set(tree.domains.map((d) => d.key))
  const viewOf = (open: string[], layers = ['structure', 'to-remove']) =>
    buildView(model, clusters, tree, {
      rootOpen: true,
      modulesOpen: domainKeys,
      open: new Set(open),
      hidden: new Set(),
      layersOn: new Set(layers),
      reveal: REVEAL_NONE,
      layers: index,
    })
  const areaKeys = clusters.list.map((c) => c.key).filter((k) => tree.domainOf.has(k))

  it('gives a folded node one badge for all it stands for, so an open area’s nodes add up to its parts', () => {
    for (const key of areaKeys) {
      const own = partsOf(clusters, tree, key).reduce(
        (sum, p) => sum + index.countsOf(`p${p}`).violations,
        0,
      )
      const shown = viewOf([key])
        .nodes.filter((n) => n.level === 'part' && n.cluster === key)
        .reduce((sum, n) => sum + (n.removes ?? 0), 0)
      expect(shown, key).toBe(own)
    }
  })

  // The real graph may have no such line to draw; `layers.test.ts` pins that one is drawn.
  it('draws a line to remove only between drawn nodes, one line for each drawn pair', () => {
    for (const key of ['module:accounts', 'module:agents', 'platform-area:ui']) {
      const v = viewOf([key])
      const ids = new Set(v.nodes.map((n) => n.id))
      const lines = v.links.filter((l) => l.layer === 'to-remove')
      for (const l of lines) {
        expect(ids.has(endId(l.source)), l.key).toBe(true)
        expect(ids.has(endId(l.target)), l.key).toBe(true)
      }
      const pairs = new Set(lines.map((l) => [endId(l.source), endId(l.target)].sort().join('|')))
      expect(pairs.size, key).toBe(lines.length)
    }
  })

  it('draws only lines that violate a rule to the foundation, whatever is open', () => {
    const v = viewOf(
      clusters.list.map((c) => c.key),
      ['structure', 'code', 'libraries', 'to-remove'],
    )
    const toFoundation = v.links.filter(
      (l) => !l.tree && [endId(l.source), endId(l.target)].includes(FOUNDATION_ID),
    )
    for (const l of toFoundation) expect(l.layer, l.key).toBe('to-remove')
    // the build guard is in no foundation, so its quick fixes run to its own category
    expect(foundationOf(model).members.length).toBeGreaterThan(0)
  })

  it('lists, under a rule’s row, exactly the rule’s violations, so the rows add up to the heading', () => {
    const rows = groupFindings(index.findingsFor('m:business'), [])
    const sum = rows.reduce((s, [, own]: [string, MapFinding[]]) => s + own.length, 0)
    expect(sum).toBe(index.countsOf('m:business').violations)
  })
})
