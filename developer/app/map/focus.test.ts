import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { focusOf, legendVocabulary, rankNeighbours } from './focus'
import { connections } from './links'
import { buildModel } from './model'
import { buildView, clusterId, partId } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const at = (id: string) => indexIn(model, id)
const layersOn = new Set(['structure', 'data', 'code'])
const openEvents = buildView(model, clusters, {
  open: new Set(['module:events']),
  hidden: new Set(),
  layersOn,
})

describe('focusOf', () => {
  it('lights only the part, its direct neighbours and the lines to them', () => {
    const focus = focusOf(openEvents.links, partId(at('screen:/events')))
    expect([...(focus?.nodes ?? [])].sort()).toEqual(
      [
        partId(at('screen:/events')),
        partId(at('collection:events')),
        partId(at('module:events')),
      ].sort(),
    )
    expect(focus?.links.size).toBe(2)
    // venues is two hops away, through events: it stays faded
    expect(focus?.nodes.has(partId(at('collection:venues')))).toBe(false)
  })

  it('is nothing when nothing is in focus', () => {
    expect(focusOf(openEvents.links, null)).toBeNull()
  })
})

describe('rankNeighbours', () => {
  it('lists the most connected neighbours first and counts the rest behind "+N more"', () => {
    const c = connections(model, at('collection:events'))
    const all = [...c.uses, ...c.usedBy]
    const ranked = rankNeighbours(model, all, 2)
    expect(ranked.shown).toHaveLength(2)
    expect(ranked.more).toBe(all.length - 2)
    const weights = ranked.shown.map((n) => model.incident[n.other].length)
    expect(weights[0]).toBeGreaterThanOrEqual(weights[1])
  })

  it('names each neighbour once', () => {
    const twice = [
      { edge: 0, other: at('collection:venues') },
      { edge: 1, other: at('collection:venues') },
    ]
    expect(rankNeighbours(model, twice).shown).toHaveLength(1)
  })
})

describe('legendVocabulary', () => {
  it('explains only what is around the part in focus', () => {
    const focus = focusOf(openEvents.links, partId(at('screen:/events')))
    const v = legendVocabulary(
      openEvents.nodes,
      openEvents.links,
      focus,
      new Set(['module:events']),
    )
    expect(v.scope).toBe('focus')
    expect([...v.kinds.keys()].sort()).toEqual(['area', 'data', 'ui'])
    expect([...v.layers.keys()].sort()).toEqual(['code', 'structure'])
  })

  it('explains the open cluster when nothing is in focus, and folds away on the overview', () => {
    const v = legendVocabulary(openEvents.nodes, openEvents.links, null, new Set(['module:events']))
    expect(v.scope).toBe('cluster')
    expect(v.kinds.has('ui')).toBe(true)
    const overview = buildView(model, clusters, { open: new Set(), hidden: new Set(), layersOn })
    const o = legendVocabulary(overview.nodes, overview.links, null, new Set())
    expect(o.scope).toBe('overview')
    expect(o.kinds.size).toBeGreaterThan(0)
    expect(overview.nodes.some((n) => n.id === clusterId('module:news'))).toBe(true)
  })
})
