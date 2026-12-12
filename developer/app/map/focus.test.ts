import { describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { focusOf, framingFocus, legendVocabulary, resolveFocus } from './focus'
import { buildModel } from './model'
import { routeFocus } from './routeFocus'
import { shortestPath } from './path'
import { buildView, clusterId, partId } from './view'

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const at = (id: string) => indexIn(model, id)
const layersOn = new Set(['structure', 'data', 'code'])
const tree = buildHierarchy(model, clusters)
const viewOf = (open: ReadonlySet<string>, layersOn: ReadonlySet<string>) =>
  buildView(model, clusters, tree, {
    rootOpen: true,
    modulesOpen: new Set(['business', 'shell']),
    open,
    hidden: new Set(),
    layersOn,
    reveal: { endpoints: 'all', tables: 'all' },
  })
const openEvents = viewOf(new Set(['module:events']), layersOn)

describe('focusOf', () => {
  it('lights the part, its direct neighbours, its ancestors and the lines touching it', () => {
    const focus = focusOf(openEvents.links, partId(at('screen:/events')))
    const nodes = focus?.nodes ?? new Set<string>()
    expect(nodes.has(partId(at('screen:/events')))).toBe(true)
    expect(nodes.has(partId(at('collection:events')))).toBe(true)
    expect(nodes.has(clusterId('module:events'))).toBe(true)
    expect(focus?.links.size).toBe(2)
    // venues is two hops away, through events: it stays faded
    expect(nodes.has(partId(at('collection:venues')))).toBe(false)
  })

  it('lights the drawn ancestors all the way up to the root', () => {
    const focus = focusOf(openEvents.links, partId(at('screen:/events')))
    const area = openEvents.nodes.find((n) => n.id === clusterId('module:events'))
    expect(area?.module).toBeTruthy()
    expect(focus?.nodes.has(`m:${area?.module}`)).toBe(true)
    expect(focus?.nodes.has('root')).toBe(true)
    // an ancestor is lit, its line is not: only the lines touching the part itself are
    expect(focus?.links.size).toBe(2)
  })

  it('is nothing when nothing is in focus', () => {
    expect(focusOf(openEvents.links, null)).toBeNull()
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
    const overview = viewOf(new Set(), layersOn)
    const o = legendVocabulary(overview.nodes, overview.links, null, new Set())
    expect(o.scope).toBe('overview')
    expect(o.kinds.size).toBeGreaterThan(0)
    expect(overview.nodes.some((n) => n.id === clusterId('module:news'))).toBe(true)
  })
})

describe('resolveFocus', () => {
  const links = openEvents.links
  const drawn = new Set(openEvents.nodes.map((n) => n.id))
  const events = partId(at('screen:/events'))
  const venues = partId(at('collection:venues'))
  const base = { links, drawn, hovered: null, selected: null, trace: null }

  it('is nothing when nothing is hovered, selected or traced', () => {
    expect(resolveFocus(base)).toBeNull()
  })

  it('lights the selection when nothing is hovered', () => {
    expect(resolveFocus({ ...base, selected: events })?.nodes.has(events)).toBe(true)
  })

  it('lets the hover win over the selection, and returns to it when the pointer leaves', () => {
    const hovering = resolveFocus({ ...base, selected: events, hovered: venues })
    expect(hovering?.nodes.has(venues)).toBe(true)
    expect(hovering?.nodes.has(events)).toBe(false)
    const left = resolveFocus({ ...base, selected: events, hovered: null })
    expect(left?.nodes.has(events)).toBe(true)
  })

  it('ignores a hover on a part that is not drawn', () => {
    const hidden = partId(at('collection:events')) + '-not-drawn'
    const focus = resolveFocus({ ...base, selected: events, hovered: hidden })
    expect(focus?.nodes.has(events)).toBe(true)
    expect(resolveFocus({ ...base, hovered: hidden })).toBeNull()
  })

  it('lets a traced path replace the hover and the selection while it is shown', () => {
    const route = shortestPath(model, at('screen:/events'), at('collection:venues'))
    if (!route) throw new Error('the fixture has a path from /events to venues')
    const trace = routeFocus(clusters, tree, links, route, drawn)
    const focus = resolveFocus({ ...base, selected: events, hovered: venues, trace })
    expect(focus).toBe(trace)
    expect(focus?.traced).toBe(true)
  })
})

describe('framingFocus', () => {
  const events = partId(at('screen:/events'))
  const base = { links: openEvents.links, selected: events, trace: null }

  it('is the selected part and its direct neighbours, without the ancestors that are lit above it', () => {
    const framed = framingFocus(base)
    expect(framed?.nodes.has('root')).toBe(false)
    expect(framed?.nodes.has(partId(at('collection:events')))).toBe(true)
    expect(resolveFocus({ ...base, drawn: new Set(), hovered: null })?.nodes.has('root')).toBe(true)
  })

  it('is an opened node and what it opened alone, never its other lines to far nodes', () => {
    const area = clusterId('module:events')
    const framed = framingFocus({ ...base, selected: area })
    const children = openEvents.links
      .filter((l) => l.tree && (typeof l.source === 'string' ? l.source : l.source.id) === area)
      .map((l) => (typeof l.target === 'string' ? l.target : l.target.id))
    expect(children.length).toBeGreaterThan(1)
    expect([...(framed?.nodes ?? [])].sort()).toEqual([area, ...children].sort())
  })

  it('is nothing without a selection, and a traced path while one shows', () => {
    expect(framingFocus({ ...base, selected: null })).toBeNull()
    const trace = { nodes: new Set(['a']), links: new Set<string>(), traced: true }
    expect(framingFocus({ ...base, trace })).toBe(trace)
  })
})
