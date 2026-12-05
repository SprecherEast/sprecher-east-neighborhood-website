import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { REVEAL_NONE } from './reveal'
import {
  buildView,
  clusterId,
  endId,
  hubIdOf,
  moduleId,
  partId,
  ROOT_ID,
  type ViewInput,
  viewIdOf,
} from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const at = (id: string) => indexIn(model, id)
const all = new Set(['structure', 'data', 'code'])
const none = new Set<string>()
const base: ViewInput = {
  rootOpen: false,
  modulesOpen: none,
  open: none,
  hidden: none,
  layersOn: all,
  reveal: REVEAL_NONE,
}
const view = (input: Partial<ViewInput>) => buildView(model, clusters, tree, { ...base, ...input })
const ids = (nodes: { id: string }[]) => nodes.map((n) => n.id).sort()
const lines = (links: ReturnType<typeof buildView>['links']) =>
  links
    .filter((l) => !l.tree)
    .map((l) => `${endId(l.source)}>${endId(l.target)}:${l.layer}:${l.count}`)
    .sort()
const tree_ = (links: ReturnType<typeof buildView>['links']) =>
  links
    .filter((l) => l.tree)
    .map((l) => `${endId(l.source)}>${endId(l.target)}`)
    .sort()

describe('viewIdOf, for the site and the groups', () => {
  it('draws the site as the root and a group as its domain, so picking or pointing at either lights that node', () => {
    expect(viewIdOf(clusters, tree, at('site:s'))).toBe(ROOT_ID)
    expect(viewIdOf(clusters, tree, at('architecture-group:governance'))).toBe(
      moduleId('governance'),
    )
    expect(hubIdOf(tree, at('module:events'))).toBeUndefined()
  })
})

describe('viewIdOf', () => {
  it('stands an area’s own part for the area node, so picking it lights and frames the area', () => {
    expect(viewIdOf(clusters, tree, at('module:events'))).toBe(clusterId('module:events'))
    expect(viewIdOf(clusters, tree, at('screen:/events'))).toBe(partId(at('screen:/events')))
  })
})

describe('buildView, the drill-down', () => {
  it('opens on the root alone, collapsed, holding its domains', () => {
    const v = view({})
    expect(ids(v.nodes)).toEqual([ROOT_ID])
    expect(v.nodes[0]).toMatchObject({
      level: 'root',
      collapsed: true,
      size: 3,
      label: 'Sprecher East',
    })
    expect(v.links).toEqual([])
  })

  it('shows the domains around the open root, each joined to it', () => {
    const v = view({ rootOpen: true })
    expect(ids(v.nodes)).toEqual(
      [ROOT_ID, moduleId('business'), moduleId('shell'), moduleId('governance')].sort(),
    )
    expect(tree_(v.links)).toEqual(['root>m:business', 'root>m:governance', 'root>m:shell'])
    expect(v.nodes.find((n) => n.id === moduleId('business'))).toMatchObject({
      collapsed: true,
      size: 2,
    })
  })

  it('shows the areas of an open domain, and carries relationships to the nearest node drawn', () => {
    const v = view({ rootOpen: true, modulesOpen: new Set(['business']) })
    expect(ids(v.nodes)).toContain(clusterId('module:events'))
    expect(tree_(v.links)).toContain('m:business>c:module:news')
    expect(lines(v.links)).toEqual(['c:module:news>c:module:events:data:1'])
  })

  it('shows an open area part by part around it, without its own node, and endpoints or tables only when switched on', () => {
    const open = {
      rootOpen: true,
      modulesOpen: new Set(['business']),
      open: new Set(['module:events']),
    }
    const hidden = view(open)
    expect(hidden.nodes.some((n) => n.id === partId(at('module:events')))).toBe(false)
    expect(ids(hidden.nodes.filter((n) => n.level === 'part'))).toEqual([
      partId(at('screen:/events')),
    ])
    const shown = view({ ...open, reveal: { endpoints: 'off', tables: 'all' } })
    expect(ids(shown.nodes.filter((n) => n.level === 'part'))).toEqual(
      [
        partId(at('collection:events')),
        partId(at('collection:venues')),
        partId(at('screen:/events')),
      ].sort(),
    )
    expect(tree_(shown.links)).toContain(`c:module:events>${partId(at('collection:events'))}`)
    expect(lines(shown.links)).toContain(
      `${partId(at('screen:/events'))}>${partId(at('collection:events'))}:code:1`,
    )
    // busy: only those with five relationships or more; none in the fixture
    const busy = view({ ...open, reveal: { endpoints: 'off', tables: 'busy' } })
    expect(busy.nodes.filter((n) => n.kind === 'data')).toEqual([])
  })

  it('draws the endpoints and tables around the selected part even when their area is closed', () => {
    const v = view({
      rootOpen: true,
      modulesOpen: new Set(['business']),
      reveal: { endpoints: 'off', tables: 'all' },
      extra: new Set([at('collection:events')]),
    })
    expect(ids(v.nodes)).toContain(partId(at('collection:events')))
  })

  it('leaves out the areas and layers switched off', () => {
    const v = view({
      rootOpen: true,
      modulesOpen: new Set(['business']),
      hidden: new Set(['module:news']),
      layersOn: new Set(['code']),
    })
    expect(ids(v.nodes)).not.toContain(clusterId('module:news'))
    expect(lines(v.links)).toEqual([])
  })

  it('marks the part that heads a group in an open area as its hub', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      edges: FIXTURE_GRAPH.edges.map((e) =>
        e.to === 'collection:venues' ? { ...e, from: 'collection:events' } : e,
      ),
    }
    const m = buildModel(graph)
    const c = buildClusters(m)
    const v = buildView(m, c, buildHierarchy(m, c), {
      ...base,
      rootOpen: true,
      modulesOpen: new Set(['business']),
      open: new Set(['module:events']),
      reveal: { endpoints: 'off', tables: 'all' },
    })
    expect(v.nodes.filter((n) => n.hub).map((n) => n.label)).toEqual(['events'])
  })
})

describe('a part named like its area', () => {
  it('carries its kind after its name, so it is never mistaken for the area', () => {
    const note = {
      ...FIXTURE_GRAPH.nodes[1],
      id: 'note:events',
      type: 'note',
      name: 'Events',
      module: 'module:events',
      aliases: [],
    }
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [...FIXTURE_GRAPH.nodes, note],
      edges: [
        ...FIXTURE_GRAPH.edges,
        {
          from: 'module:events',
          to: 'note:events',
          type: 'contains',
          layer: 'structure',
          count: 1,
          via: [],
        },
      ],
    }
    const m = buildModel(graph)
    const c = buildClusters(m)
    const view = buildView(m, c, buildHierarchy(m, c), {
      ...base,
      rootOpen: true,
      modulesOpen: new Set(['business']),
      open: new Set(['module:events']),
    })
    const labels = view.nodes.map((n) => n.label)
    expect(labels).toContain('Events (note)')
    expect(labels.filter((l) => l === 'Events')).toHaveLength(1)
  })
})

describe('parts drawn whatever their switches (the selection, what it reveals, a traced route)', () => {
  it('draws such a part even when its domain is closed, but never when its area is switched off', () => {
    const lonely = at('screen:/lonely')
    const shown = view({
      rootOpen: true,
      modulesOpen: new Set(['business']),
      extra: new Set([lonely]),
    })
    expect(ids(shown.nodes)).toContain(partId(lonely))
    // its area is folded into App shell: the part hangs from the domain, the way to it
    expect(ids(shown.nodes)).not.toContain(clusterId('site:s'))
    expect(shown.nodes.find((n) => n.id === partId(lonely))?.parent).toBe(moduleId('shell'))
    const events = at('collection:events')
    const closed = view({ rootOpen: true, modulesOpen: new Set(), extra: new Set([events]) })
    // an area that is drawn is the way to its part, closed
    expect(closed.nodes.find((n) => n.id === clusterId('module:events'))?.collapsed).toBe(true)
    const hidden = view({
      rootOpen: true,
      modulesOpen: new Set(['business']),
      hidden: new Set(['site:s']),
      extra: new Set([lonely]),
    })
    expect(ids(hidden.nodes)).not.toContain(partId(lonely))
  })
})
