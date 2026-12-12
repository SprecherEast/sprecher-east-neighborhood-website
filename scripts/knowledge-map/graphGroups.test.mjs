import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import { MAX_DIRECT_PARTS, assemble, makeEdge, makeNode } from './graph.mjs'
import { vocabulary } from './vocabulary.mjs'

const vocab = vocabulary(JSON.parse(fs.readFileSync('docs/knowledge/note-schema.json', 'utf8')))
const exists = (file) => ['a.ts', 'b.ts', 'c.md'].includes(file)
const run = (parts) => assemble(parts, { exists, vocab })

const site = makeNode({ id: 'site:s', type: 'site', name: 'S', path: 'c.md' })
const contain = (to, from = 'site:s') => makeEdge({ from, to, type: 'contains' })
const placed = (...ids) => ({ nodes: [site], edges: ids.map((id) => contain(id)) })
const make = (id, type, group = 'business', path = 'a.ts') =>
  makeNode({ id, type, name: id, path, group })

describe('assemble: groups', () => {
  it('fails when a node is in no group, an unknown one, or another group than its parent', () => {
    const lone = makeNode({ id: 'module:l', type: 'module', name: 'l', path: 'a.ts' })
    const odd = make('module:o', 'module', 'misc')
    const { errors } = run([
      placed('module:l', 'module:o', 'module:a'),
      {
        nodes: [
          lone,
          odd,
          make('module:a', 'module'),
          make('collection:c', 'collection', 'design'),
        ],
        edges: [contain('collection:c', 'module:a')],
      },
    ])
    expect([...errors].sort((a, b) => a.node.localeCompare(b.node))).toEqual([
      {
        rule: 'NODE-GROUP',
        node: 'collection:c',
        message: 'is in group "design" but its parent module:a is in "business"',
      },
      { rule: 'NODE-GROUP', node: 'module:l', message: 'group "" is not one of the eight groups' },
      {
        rule: 'NODE-GROUP',
        node: 'module:o',
        message: 'group "misc" is not one of the eight groups',
      },
    ])
  })
})

describe('assemble: the cap on direct parts', () => {
  const holding = (holder, count) => {
    const parts = Array.from({ length: count }, (_, i) =>
      make(`collection:${holder.id}-${i}`, 'collection'),
    )
    return {
      nodes: [holder, ...parts],
      edges: [contain(holder.id), ...parts.map((n) => contain(n.id, holder.id))],
    }
  }
  const burst = (parts) => run(parts).errors.filter((e) => e.rule === 'NODE-BURST')

  it.each([
    'architecture-group',
    'group',
    'module',
    'platform-area',
    'feature',
    'layer',
    'collection',
    'page-cluster',
    'ci-workflow',
    'a-type-added-later',
  ])('fails a %s holding more than the cap, and not one holding exactly the cap', (type) => {
    const id = `${type}:x`
    expect(
      burst([{ nodes: [site], edges: [] }, holding(make(id, type), MAX_DIRECT_PARTS)]),
    ).toEqual([])
    expect(
      burst([{ nodes: [site], edges: [] }, holding(make(id, type), MAX_DIRECT_PARTS + 1)]),
    ).toEqual([
      {
        rule: 'NODE-BURST',
        node: id,
        message: `holds ${MAX_DIRECT_PARTS + 1} direct parts, more than ${MAX_DIRECT_PARTS}: nest it into areas`,
      },
    ])
  })

  it('does not cap the site, which holds only the eight groups', () => {
    const parts = Array.from({ length: MAX_DIRECT_PARTS + 1 }, (_, i) =>
      make(`module:m${i}`, 'module'),
    )
    expect(burst([{ nodes: [site, ...parts], edges: parts.map((n) => contain(n.id)) }])).toEqual([])
  })

  // the ids that once had an exception, and the busiest real containers: none may hold more than the cap
  it.each(['platform-area:ui', 'module:accounts', 'module:agents', 'group:libraries'])(
    'has no exception: %s fails above the cap like any other node',
    (id) => {
      const node = make(id, id.split(':')[0])
      expect(
        burst([{ nodes: [site], edges: [] }, holding(node, MAX_DIRECT_PARTS + 1)]),
      ).toHaveLength(1)
    },
  )
})
