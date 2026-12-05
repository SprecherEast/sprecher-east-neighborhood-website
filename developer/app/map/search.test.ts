import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { shortestPath } from './path'
import { searchNodes } from './search'

const model = buildModel(FIXTURE_GRAPH)
const at = (id: string) => indexIn(model, id)

describe('searchNodes', () => {
  it('ranks a part named by the word above a rule whose sentence holds it', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodeTypes: {
        ...FIXTURE_GRAPH.nodeTypes,
        'business-rule': { group: 'product', what: 'A rule.' },
      },
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        {
          ...FIXTURE_GRAPH.nodes[7],
          id: 'business-rule:a',
          type: 'business-rule',
          name: 'A column link button sits at the end',
        },
        {
          ...FIXTURE_GRAPH.nodes[7],
          id: 'shared-component:buttonrow',
          type: 'shared-component',
          name: 'ButtonRow',
        },
        {
          ...FIXTURE_GRAPH.nodes[7],
          id: 'shared-component:button',
          type: 'shared-component',
          name: 'Button',
        },
      ],
    }
    const m = buildModel(graph)
    const names = searchNodes(m, 'butt').map((r) => m.nodes[r.node].name)
    expect(names).toEqual(['Button', 'ButtonRow', 'A column link button sits at the end'])
  })

  it('finds by name, ranking an exact name before a partial one', () => {
    const found = searchNodes(model, 'events')
    expect(found[0].node).toBe(at('collection:events'))
    expect(found.map((f) => f.node)).toContain(at('module:events'))
  })

  it('finds by alias, path, field name and detail, and says where it matched', () => {
    expect(searchNodes(model, 'calendar')[0]).toMatchObject({
      node: at('module:events'),
      matched: 'alias',
    })
    expect(searchNodes(model, 'app/events/page')[0]).toMatchObject({
      node: at('screen:/events'),
      matched: 'path',
    })
    expect(searchNodes(model, 'venue')).toContainEqual({
      node: at('collection:events'),
      matched: 'field',
    })
  })

  it('ignores case and surrounding space, and needs every word', () => {
    expect(searchNodes(model, '  NEWS ')[0].node).toBe(at('module:news'))
    expect(searchNodes(model, 'news zzz')).toEqual([])
  })

  it('returns nothing for an empty query and respects the limit', () => {
    expect(searchNodes(model, '  ')).toEqual([])
    expect(searchNodes(model, 'e', 2)).toHaveLength(2)
  })
})

describe('shortestPath', () => {
  it('finds the fewest steps, in either direction of a relationship', () => {
    const route = shortestPath(model, at('collection:posts'), at('collection:venues'))
    if (!route) throw new Error('no route')
    expect(route.nodes[0]).toBe(at('collection:posts'))
    expect(route.nodes.at(-1)).toBe(at('collection:venues'))
    expect(route.nodes).toHaveLength(3)
    expect(route.edges).toHaveLength(2)
  })

  it('can be limited to some layers, and says nothing when there is no route', () => {
    const only = (layer: string) => (edge: { layer: string }) => edge.layer === layer
    expect(
      shortestPath(model, at('collection:posts'), at('screen:/lonely'), only('data')),
    ).toBeNull()
    expect(
      shortestPath(model, at('screen:/events'), at('collection:venues'), only('data')),
    ).toBeNull()
  })

  it('is a single step from a node to itself', () => {
    expect(shortestPath(model, at('module:news'), at('module:news'))).toEqual({
      nodes: [at('module:news')],
      edges: [],
    })
  })
})

describe('searchNodes, leaving nodes out', () => {
  it('leaves out the nodes `skip` names, however well they match', () => {
    const model = buildModel(FIXTURE_GRAPH)
    const events = model.index.get('module:events') ?? -1
    expect(searchNodes(model, 'Events').map((r) => r.node)).toContain(events)
    expect(searchNodes(model, 'Events', 50, (i) => i === events).map((r) => r.node)).not.toContain(
      events,
    )
  })
})
