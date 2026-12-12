import { describe, expect, it } from 'vitest'

import { GROUPS, classify } from '../architecture/model.mjs'
import { makeEdge, makeNode } from './graph.mjs'
import { GROUPS_RECORD, groupNodeId, groupOfFolder, groupOfPath, placeInGroups } from './groups.mjs'

const SITE = 'site:s'
const node = (id, path, extra = {}) => makeNode({ id, type: 'module', name: id, path, ...extra })
const contains = (from, to) => makeEdge({ from, to, type: 'contains' })

describe('groupOfPath and groupOfFolder', () => {
  it('give what classify gives a path, and a folder the group of what it holds', () => {
    expect(groupOfPath('src/modules/events/README.md')).toBe(
      classify('src/modules/events/README.md').group,
    )
    expect(groupOfPath('src/modules/events/README.md')).toBe('business')
    expect(groupOfPath('package.json')).toBe('delivery')
    expect(groupOfFolder('docs/roles')).toBe('delivery')
    expect(groupOfFolder('docs/guidelines')).toBe('governance')
    expect(groupOfFolder('.agents/skills')).toBe('delivery')
    expect(groupOfPath('data/.gitkeep')).toBe('')
  })

  it('asks a folder as a folder first: a platform area with no note is not taken for a file of the platform index', () => {
    expect(groupOfPath('src/platform/ui')).toBe('design')
    expect(groupOfPath('src/platform/lib')).toBe('kernel')
    expect(groupOfPath('src/platform/theme')).toBe('design')
    expect(groupOfPath('src/platform/payload')).toBe('services')
    expect(groupOfPath('src/modules/events')).toBe('business')
    expect(groupOfPath('src/platform/index.ts')).toBe('services')
  })
})

describe('placeInGroups', () => {
  const parts = [
    {
      nodes: [
        makeNode({ id: SITE, type: 'site', name: 'S', path: 'docs/project.md' }),
        node('module:events', 'src/modules/events/README.md'),
        node('platform-area:ui', 'src/platform/ui/README.md'),
        node('collection:events', 'docs/reference/content-types/events.md'),
        node('group:libraries', 'package.json', { group: 'external' }),
        node('library:zod', 'package.json'),
        node('thing:nowhere', 'data/.gitkeep'),
      ],
      edges: [
        contains(SITE, 'module:events'),
        contains(SITE, 'platform-area:ui'),
        contains('module:events', 'collection:events'),
        contains(SITE, 'group:libraries'),
        contains('group:libraries', 'library:zod'),
        contains(SITE, 'thing:nowhere'),
        makeEdge({ from: 'module:events', to: 'platform-area:ui', type: 'uses' }),
      ],
    },
  ]
  const placed = placeInGroups(parts, SITE)
  const nodes = placed.flatMap((p) => p.nodes)
  const edges = placed.flatMap((p) => p.edges)
  const group = (id) => nodes.find((n) => n.id === id).group
  const has = (from, to) =>
    edges.some((e) => e.from === from && e.to === to && e.type === 'contains')

  it('adds one node for each of the eight groups, named and described by the model, held by the site', () => {
    for (const g of GROUPS) {
      expect(nodes.find((n) => n.id === groupNodeId(g.key))).toMatchObject({
        type: 'architecture-group',
        name: g.name,
        summary: g.purpose,
        path: GROUPS_RECORD,
        group: g.key,
      })
      expect(has(SITE, groupNodeId(g.key))).toBe(true)
    }
  })

  it('gives each group node its rank in the model, so a reader draws them in the model’s order', () => {
    GROUPS.forEach((g, rank) =>
      expect(nodes.find((n) => n.id === groupNodeId(g.key)).rank).toBe(rank),
    )
    expect(nodes.find((n) => n.id === 'module:events')).not.toHaveProperty('rank')
  })

  it('moves a part hung off the site under its group, by classify, or the group it names itself', () => {
    expect(has(groupNodeId('business'), 'module:events')).toBe(true)
    expect(has(groupNodeId('design'), 'platform-area:ui')).toBe(true)
    expect(has(groupNodeId('external'), 'group:libraries')).toBe(true)
    expect(has(SITE, 'module:events')).toBe(false)
  })

  it('gives a part the group of the part that holds it, whatever its own path says', () => {
    expect(group('collection:events')).toBe('business')
    expect(group('library:zod')).toBe('external')
  })

  it('leaves a part no row settles without a group, and moves no other relationship', () => {
    expect(group('thing:nowhere')).toBe('')
    expect(has(SITE, 'thing:nowhere')).toBe(true)
    expect(edges.filter((e) => e.type === 'uses')).toEqual([
      expect.objectContaining({ from: 'module:events', to: 'platform-area:ui' }),
    ])
  })
})
