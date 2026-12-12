import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy, domainsToAreas } from './domains'
import { FIXTURE_GRAPH } from './fixture'
import { buildModel } from './model'
import { greyOf } from './palette'
import { nodeColour, type Look } from './paint2d'
import { palette } from './paint2d.testkit'
import { REVEAL_NONE } from './reveal'
import { buildView, clusterId, moduleId, type ViewNode } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const opening = (open: string[] = []) =>
  buildView(model, clusters, tree, {
    rootOpen: true,
    modulesOpen: domainsToAreas(tree),
    open: new Set(open),
    hidden: new Set(),
    layersOn: new Set(['structure']),
    reveal: REVEAL_NONE,
  })

/**
 * The opening (the owner's decision of 2026-12-06 on #1753): the site and its groups are lit; the level directly
 * under each group is drawn closed and grey; nothing deeper is open until it is clicked.
 */
describe('the opening view', () => {
  it('greys the level under each group, and lights the site and the groups', () => {
    const v = opening()
    const under = v.nodes.filter((n) => n.level !== 'root' && n.level !== 'module')
    expect(under.length).toBeGreaterThan(0)
    for (const n of under) expect(n.muted, n.id).toBe(true)
    for (const n of v.nodes.filter((x) => x.level === 'root' || x.level === 'module'))
      expect(n.muted, n.id).toBeFalsy()
  })

  it('lights an area once it is opened, and what it opened', () => {
    const v = opening(['module:events'])
    expect(v.nodes.find((n) => n.id === clusterId('module:events'))?.muted).toBeFalsy()
    for (const n of v.nodes.filter((x) => x.cluster === 'module:events'))
      expect(n.muted, n.id).toBeFalsy()
    expect(v.nodes.find((n) => n.id === clusterId('module:news'))?.muted).toBe(true)
  })
})

describe('a greyed node’s colour', () => {
  const look = (selected: string | null): Look => ({
    palette,
    areas: ['#336699'],
    focus: null,
    selected,
  })
  const area = {
    id: 'c:module:news',
    level: 'cluster',
    module: 'business',
    tone: 0,
    muted: true,
  } as ViewNode

  it('is the grey of its group’s colour, as light as the colour itself so it keeps its contrast', () => {
    expect(nodeColour(area, look(null))).toBe(greyOf('#336699'))
  })

  it('takes its group’s colour while its group or the node itself is picked', () => {
    expect(nodeColour(area, look(moduleId('business')))).toBe('#336699')
    expect(nodeColour(area, look(area.id))).toBe('#336699')
  })
})

describe('greyOf', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  }

  it.each(['#336699', '#b4457e', '#22aa66', '#8f6a00'])(
    'turns %s grey at the same luminance',
    (hex) => {
      const grey = greyOf(hex)
      expect(grey.slice(1, 3)).toBe(grey.slice(3, 5))
      expect(grey.slice(3, 5)).toBe(grey.slice(5, 7))
      expect(luminance(grey)).toBeCloseTo(luminance(hex), 2)
    },
  )
})

describe('a group whose only area is one document', () => {
  // the site-wide screens without /about: the App shell's one area draws a single part
  const graph = {
    ...FIXTURE_GRAPH,
    nodes: FIXTURE_GRAPH.nodes.filter((n) => n.id !== 'screen:/about'),
    edges: FIXTURE_GRAPH.edges.filter((e) => e.to !== 'screen:/about'),
  }
  const m = buildModel(graph)
  const c = buildClusters(m)
  const t = buildHierarchy(m, c)
  const v = buildView(m, c, t, {
    rootOpen: true,
    modulesOpen: new Set(t.domains.map((d) => d.key)),
    open: new Set(),
    hidden: new Set(),
    layersOn: new Set(['structure']),
    reveal: REVEAL_NONE,
  })
  const shell = v.nodes.find((n) => n.id === moduleId('shell'))

  it('has nothing to open: it is drawn open, with no child, so a click shows its details and opens nothing', () => {
    expect(shell?.collapsed).toBe(false)
    expect(v.links.filter((l) => l.tree && l.source === shell?.id)).toEqual([])
  })
})
