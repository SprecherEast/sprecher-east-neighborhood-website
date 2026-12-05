import { describe, expect, it } from 'vitest'

import { GROUPS } from '../architecture/model.mjs'
import { FILES, inputs } from './fixture.mjs'
import { scanGraph } from './scan.mjs'

describe('scanGraph', () => {
  const { graph, errors } = scanGraph(inputs())
  const ids = graph.nodes.map((n) => n.id)
  const edge = (from, to, type) =>
    graph.edges.find((e) => e.from === from && e.to === to && e.type === type)

  it('finds no error in a repository whose paths all exist', () => {
    expect(errors).toEqual([])
  })

  it('has a node of every kind the inputs hold', () => {
    for (const id of [
      'site:sprecher-east',
      'module:events',
      'platform-area:ui',
      'note:src/modules/events/README.md',
      'business-rule:src/modules/events/README.md#1',
      'collection:events',
      'collection:media',
      'screen:/events/[slug]',
      'page-cluster:/events',
      'endpoint:rest:/api/events',
      'endpoint:graphql:/api/graphql',
      'mcp-tool:findEvents',
      'shared-component:Button',
      'library:zod',
      'skill:wrapped',
      'decision:0001-start',
      'ci-workflow:lint',
      'check:lint#eslint',
      'scheduled-task:weekday-scout',
      'scheduled-task:server-cron-install-cron',
    ]) {
      expect(ids).toContain(id)
    }
  })

  it('has a node for every note in the map, once', () => {
    expect(ids.filter((id) => id.startsWith('note:'))).toEqual([
      'note:src/modules/events/README.md',
      'note:src/platform/ui/README.md',
    ])
  })

  it('draws the connections between them', () => {
    expect(edge('collection:events', 'collection:media', 'references')).toMatchObject({
      layer: 'data',
    })
    expect(edge('module:events', 'platform-area:ui', 'depends-on')).toMatchObject({ layer: 'code' })
    expect(edge('mcp-tool:findEvents', 'collection:events', 'reads')).toMatchObject({
      layer: 'mcp',
    })
    expect(edge('endpoint:rest:/api/events', 'collection:events', 'exposes')).toMatchObject({
      layer: 'api',
    })
    expect(edge('module:events', 'decision:0001-start', 'decided-by')).toMatchObject({
      layer: 'docs',
    })
    expect(edge('note:src/modules/events/README.md', 'collection:events', 'mentions')).toBeDefined()
    expect(edge('module:events', 'library:zod', 'uses')).toMatchObject({ layer: 'libraries' })
    expect(edge('module:events', 'shared-component:Button', 'uses')).toBeDefined()
    expect(edge('skill:wrapped', 'path:AGENTS.md', 'mentions')).toBeUndefined()
  })

  it('gives every node a path that exists in the repository', () => {
    for (const node of graph.nodes) {
      expect(FILES.some((f) => f === node.path || f.startsWith(`${node.path}/`))).toBe(true)
    }
  })

  it('lists a map entry whose note file is missing as a gap, not dropping it silently', () => {
    const lost = inputs()
    lost.files = lost.files.filter((f) => f !== 'src/platform/ui/README.md')
    const { graph: partial } = scanGraph(lost)
    expect(partial.gaps).toContainEqual({
      kind: 'map-note-missing',
      node: 'site:sprecher-east',
      message: 'docs/knowledge/map.json lists src/platform/ui/README.md, which does not exist',
    })
    expect(partial.nodes.map((n) => n.id)).not.toContain('note:src/platform/ui/README.md')
  })

  it('is the same graph whatever order the files and notes come in', () => {
    const shuffled = inputs()
    shuffled.files = [...shuffled.files].reverse()
    expect(scanGraph(shuffled).graph).toEqual(graph)
  })

  it('fails with the node and path when a node path is missing from the files', () => {
    const broken = inputs()
    broken.files = broken.files.filter((f) => f !== 'src/platform/ui/Button.tsx')
    const { errors: found } = scanGraph(broken)
    expect(found).toContainEqual({
      rule: 'NODE-PATH',
      node: 'shared-component:Button',
      message: 'path "src/platform/ui/Button.tsx" does not exist',
    })
  })

  it('puts every node but the site in one of the eight groups, in the group of its parent', () => {
    const parent = new Map(
      graph.edges.filter((e) => e.type === 'contains').map((e) => [e.to, e.from]),
    )
    const byId = new Map(graph.nodes.map((n) => [n.id, n]))
    for (const node of graph.nodes) {
      if (node.type === 'site') continue
      expect(
        GROUPS.map((g) => g.key),
        node.id,
      ).toContain(node.group)
      const holder = byId.get(parent.get(node.id))
      if (holder.type !== 'site') expect(node.group, node.id).toBe(holder.group)
    }
  })

  it('has one group node for each of the eight groups, held by the site, each holding its areas', () => {
    const groups = graph.nodes.filter((n) => n.type === 'architecture-group')
    expect(groups.map((n) => n.id).sort()).toEqual(
      GROUPS.map((g) => `architecture-group:${g.key}`).sort(),
    )
    for (const node of groups) expect(edge('site:sprecher-east', node.id, 'contains')).toBeDefined()
    expect(edge('site:sprecher-east', 'module:events', 'contains')).toBeUndefined()
    expect(edge('architecture-group:business', 'module:events', 'contains')).toBeDefined()
    expect(edge('architecture-group:design', 'platform-area:ui', 'contains')).toBeDefined()
    expect(edge('architecture-group:services', 'platform-area:payload', 'contains')).toBeDefined()
    expect(edge('architecture-group:external', 'group:libraries', 'contains')).toBeDefined()
    expect(edge('architecture-group:governance', 'group:decisions', 'contains')).toBeDefined()
    expect(edge('architecture-group:governance', 'group:guidelines', 'contains')).toBeDefined()
    expect(edge('architecture-group:delivery', 'group:skills', 'contains')).toBeDefined()
    expect(edge('architecture-group:delivery', 'group:roles', 'contains')).toBeDefined()
    expect(edge('architecture-group:delivery', 'group:scheduled-tasks', 'contains')).toBeDefined()
    expect(edge('group:guidelines', 'group:guidelines/frontend-patterns', 'contains')).toBeDefined()
  })

  it('keeps a job and a content type in the group of the area that holds it, and is at version 2', () => {
    const group = (id) => graph.nodes.find((n) => n.id === id).group
    expect(group('collection:events')).toBe('business')
    expect(group('library:zod')).toBe('external')
    expect(group('ci-workflow:lint')).toBe('delivery')
    expect(graph.version).toBe(2)
  })

  it('holds each layer of an area in the area, and a part in the layer whose folder keeps its file', () => {
    expect(edge('module:events', 'layer:events/cms', 'contains')).toBeDefined()
    expect(edge('layer:events/cms', 'collection:events', 'contains')).toBeDefined()
    expect(edge('module:events', 'collection:events', 'contains')).toBeUndefined()
    expect(graph.nodes.find((n) => n.id === 'layer:events/cms')).toMatchObject({
      type: 'layer',
      group: 'business',
    })
  })

  it('draws a layer using a platform area and a library, and the area line is their sum', () => {
    expect(edge('layer:events/cms', 'platform-area:ui', 'uses')).toMatchObject({
      count: 1,
      typeOnly: false,
    })
    expect(edge('layer:events/cms', 'library:zod', 'uses')).toMatchObject({ count: 1 })
    expect(edge('module:events', 'platform-area:ui', 'uses')).toMatchObject({ count: 1 })
    expect(edge('module:events', 'library:zod', 'uses')).toMatchObject({ count: 1 })
  })
})
