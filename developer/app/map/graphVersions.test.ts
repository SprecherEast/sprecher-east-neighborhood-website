import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { asVersionOne } from './graphVersions'
import type { MapEdge, MapGraph, MapNode } from './types'

const node = (id: string, type: string, module = '', name = id): MapNode => ({
  id,
  type,
  name,
  summary: '',
  path: 'a',
  module,
  aliases: [],
  fields: [],
  facts: [],
  watchOuts: [],
  links: [],
})
const contains = (from: string, to: string): MapEdge => ({
  from,
  to,
  type: 'contains',
  layer: 'structure',
  count: 1,
  via: [],
})

const V2: MapGraph = {
  ...FIXTURE_GRAPH,
  version: 2,
  nodeTypes: {
    ...FIXTURE_GRAPH.nodeTypes,
    'architecture-group': { group: 'how-we-work', what: 'g' },
  },
  nodes: [
    node('site:s', 'site'),
    node('architecture-group:business', 'architecture-group'),
    node('architecture-group:delivery', 'architecture-group'),
    node('architecture-group:governance', 'architecture-group'),
    node('module:events', 'module', 'module:events'),
    node('group:skills', 'group', 'group:skills'),
    node('skill:wrapped', 'skill', 'group:skills'),
    node('group:guidelines', 'group', 'group:guidelines'),
    node('group:guidelines/frontend-patterns', 'group', 'group:guidelines'),
    node('group:scheduled-tasks', 'group', 'group:scheduled-tasks'),
    node('scheduled-task:scout', 'scheduled-task', 'group:scheduled-tasks'),
  ],
  edges: [
    contains('site:s', 'architecture-group:business'),
    contains('site:s', 'architecture-group:delivery'),
    contains('site:s', 'architecture-group:governance'),
    contains('architecture-group:business', 'module:events'),
    contains('architecture-group:delivery', 'group:skills'),
    contains('group:skills', 'skill:wrapped'),
    contains('architecture-group:governance', 'group:guidelines'),
    contains('group:guidelines', 'group:guidelines/frontend-patterns'),
    contains('architecture-group:delivery', 'group:scheduled-tasks'),
    contains('group:scheduled-tasks', 'scheduled-task:scout'),
  ],
}

describe('asVersionOne', () => {
  it('returns a version 1 graph as it is', () => {
    expect(asVersionOne(FIXTURE_GRAPH)).toBe(FIXTURE_GRAPH)
  })

  const graph = asVersionOne(V2)
  const parent = (id: string) => graph.edges.find((e) => e.type === 'contains' && e.to === id)?.from
  const moduleOf = (id: string) => graph.nodes.find((n) => n.id === id)?.module

  it('drops the group nodes and hangs what they held off the site, so every node keeps one parent', () => {
    expect(graph.nodes.some((n) => n.type === 'architecture-group')).toBe(false)
    expect(graph.nodeTypes['architecture-group']).toBeUndefined()
    expect(parent('module:events')).toBe('site:s')
    for (const n of graph.nodes) {
      if (n.type !== 'site')
        expect(
          graph.edges.filter((e) => e.type === 'contains' && e.to === n.id),
          n.id,
        ).toHaveLength(1)
    }
    expect(graph.edges.every((e) => !e.from.startsWith('architecture-group:'))).toBe(true)
    expect(graph.edges.every((e) => !e.to.startsWith('architecture-group:'))).toBe(true)
  })

  it('puts the document areas under one "How we work" heading again, and the schedule apart as before', () => {
    expect(parent('group:how-we-work')).toBe('site:s')
    expect(parent('group:skills')).toBe('group:how-we-work')
    expect(parent('group:guidelines')).toBe('group:how-we-work')
    expect(parent('group:scheduled-tasks')).toBe('group:how-we-work')
    expect(moduleOf('skill:wrapped')).toBe('group:how-we-work')
    expect(moduleOf('group:guidelines/frontend-patterns')).toBe('group:how-we-work')
    expect(moduleOf('scheduled-task:scout')).toBe('group:scheduled-tasks')
    expect(moduleOf('module:events')).toBe('module:events')
  })
})
