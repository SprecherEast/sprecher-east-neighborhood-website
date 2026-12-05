import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy, foldedAway } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import { buildView, clusterId, endId, moduleId, partId, type ViewInput, viewIdOf } from './view'

const base: ViewInput = {
  rootOpen: false,
  modulesOpen: new Set(),
  open: new Set(),
  hidden: new Set(),
  layersOn: new Set(['structure', 'data', 'code']),
  reveal: REVEAL_NONE,
}
const ids = (nodes: { id: string }[]) => nodes.map((n) => n.id).sort()
const tree_ = (links: ReturnType<typeof buildView>['links']) =>
  links
    .filter((l) => l.tree)
    .map((l) => `${endId(l.source)}>${endId(l.target)}`)
    .sort()

describe('a level with one child, folded into its parent as a mind map does', () => {
  // News keeps one part, and Governance one area: the graph keeps both levels, the map folds them away
  const single = {
    ...FIXTURE_GRAPH,
    nodes: FIXTURE_GRAPH.nodes.filter(
      (n) =>
        !['collection:authors', 'group:guidelines', 'guideline:a', 'guideline:b'].includes(n.id),
    ),
  }
  const m = buildModel(single)
  const c = buildClusters(m)
  const t = buildHierarchy(m, c)
  const of = (id: string) => indexIn(m, id)
  const shown = (input: Partial<ViewInput>) => buildView(m, c, t, { ...base, ...input })

  it('opens a domain of one area straight to that area’s parts, with no node for the area', () => {
    const v = shown({ rootOpen: true, modulesOpen: new Set(['governance']) })
    expect(ids(v.nodes)).not.toContain(clusterId('group:decisions'))
    expect(tree_(v.links)).toContain(`${moduleId('governance')}>${partId(of('decision:0001'))}`)
    expect(tree_(v.links)).toContain(`${moduleId('governance')}>${partId(of('decision:0002'))}`)
    // closed, it counts the parts it holds, not its one area
    const closed = shown({ rootOpen: true })
    expect(closed.nodes.find((n) => n.id === moduleId('governance'))?.size).toBe(2)
  })

  it('draws an area of one part as that part, under its domain', () => {
    const v = shown({ rootOpen: true, modulesOpen: new Set(['business']) })
    expect(ids(v.nodes)).not.toContain(clusterId('module:news'))
    expect(tree_(v.links)).toContain(`${moduleId('business')}>${partId(of('collection:posts'))}`)
    // the area's own node, and a line to it, land on the part drawn in its place
    expect(viewIdOf(c, t, of('module:news'))).toBe(partId(of('collection:posts')))
    expect(viewIdOf(c, t, of('group:decisions'))).toBe(moduleId('governance'))
  })

  it('keeps every displayed container with more than one child, or none', () => {
    const v = shown({
      rootOpen: true,
      modulesOpen: new Set(t.domains.map((d) => d.key)),
      open: new Set(c.list.map((x) => x.key)),
      reveal: { endpoints: 'all', tables: 'all' },
    })
    const children = new Map<string, number>()
    for (const l of v.links.filter((x) => x.tree))
      children.set(endId(l.source), (children.get(endId(l.source)) ?? 0) + 1)
    expect([...children].filter(([, n]) => n === 1)).toEqual([])
  })
})

describe('foldedAway', () => {
  it('names the own nodes of the areas the map folds away, and no other part', () => {
    const single = {
      ...FIXTURE_GRAPH,
      nodes: FIXTURE_GRAPH.nodes.filter(
        (n) =>
          !['collection:authors', 'group:guidelines', 'guideline:a', 'guideline:b'].includes(n.id),
      ),
    }
    const m = buildModel(single)
    const c = buildClusters(m)
    const t = buildHierarchy(m, c)
    const of = (id: string) => indexIn(m, id)
    expect(foldedAway(c, t, of('group:decisions'))).toBe(true)
    expect(foldedAway(c, t, of('module:news'))).toBe(true)
    expect(foldedAway(c, t, of('module:events'))).toBe(false)
    expect(foldedAway(c, t, of('decision:0001'))).toBe(false)
  })
})
