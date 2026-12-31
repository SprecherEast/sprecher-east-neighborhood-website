import { describe, expect, it } from 'vitest'

import { buildLayers, placeInLayers } from './layers.mjs'

const ownerOf = (file) => {
  const match = /^src\/(modules|platform)\/([^/]+)\//.exec(file)
  if (!match) return null
  const type = match[1] === 'modules' ? 'module' : 'platform-area'
  return { id: `${type}:${match[2]}`, top: `${type}:${match[2]}` }
}

const files = [
  'src/modules/events/index.ts',
  'src/modules/events/server.ts',
  'src/modules/events/cms/events.ts',
  'src/modules/events/domain/rule.ts',
  'src/modules/events/domain/rule.test.ts',
  'src/modules/events/ui/Card.tsx',
  'src/modules/news/ui/Post.tsx',
  'src/modules/news/ui/testing/helper.ts',
  'src/modules/news/data/only.test.ts',
  'src/platform/lib/getURL.ts',
]

describe('buildLayers', () => {
  const { nodes, edges, layerIdOf } = buildLayers({ files, ownerOf })

  it('makes a layer node for each layer of each business area that has source, and no empty one', () => {
    expect(nodes.map((n) => n.id)).toEqual([
      'layer:events/cms',
      'layer:events/domain',
      'layer:events/entry',
      'layer:events/ui',
      'layer:news/ui',
    ])
    expect(nodes.every((n) => n.type === 'layer')).toBe(true)
  })

  it('names each layer by the architecture model, with its area, and opens its folder', () => {
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    expect(byId['layer:events/domain']).toMatchObject({
      name: 'Events: Domain rules',
      path: 'src/modules/events/domain',
      module: 'module:events',
    })
    expect(byId['layer:events/entry']).toMatchObject({
      name: 'Events: Entry files',
      path: 'src/modules/events',
    })
    expect(byId['layer:news/ui'].name).toBe('News: Screens')
  })

  it('holds each layer in its area, once', () => {
    expect(edges).toContainEqual(
      expect.objectContaining({
        from: 'module:events',
        to: 'layer:events/domain',
        type: 'contains',
      }),
    )
    expect(edges.filter((e) => e.to === 'layer:news/ui')).toHaveLength(1)
    expect(edges.every((e) => e.type === 'contains')).toBe(true)
  })

  it('holds the address file in a layer of its own, never with the entry files (#1981)', () => {
    const withAddresses = buildLayers({
      files: ['src/modules/accounts/server.ts', 'src/modules/accounts/paths.ts'],
      ownerOf,
    })
    expect(withAddresses.layerIdOf('src/modules/accounts/paths.ts')).toBe('layer:accounts/address')
    expect(withAddresses.layerIdOf('src/modules/accounts/server.ts')).toBe('layer:accounts/entry')
    const byId = Object.fromEntries(withAddresses.nodes.map((n) => [n.id, n]))
    expect(byId['layer:accounts/address']).toMatchObject({
      name: 'Accounts: Address file',
      path: 'src/modules/accounts/paths.ts',
    })
    expect(byId['layer:accounts/entry'].facts).toContainEqual({ label: 'Files', value: '1' })
  })

  it('says which layer holds a file, with the four entry files in one', () => {
    expect(layerIdOf('src/modules/events/domain/rule.ts')).toBe('layer:events/domain')
    expect(layerIdOf('src/modules/events/index.ts')).toBe('layer:events/entry')
    expect(layerIdOf('src/modules/events/server.ts')).toBe('layer:events/entry')
    expect(layerIdOf('src/platform/lib/getURL.ts')).toBeNull()
    // a layer that holds only tests has no node, so no file is placed in it
    expect(layerIdOf('src/modules/news/data/only.test.ts')).toBeNull()
    expect(layerIdOf('src/modules/news/data/')).toBeNull()
    expect(layerIdOf('src/payload.config.ts')).toBeNull()
  })
})

describe('placeInLayers', () => {
  const layers = buildLayers({ files, ownerOf })
  const part = (nodes, edges) => ({ nodes, edges, gaps: [] })
  const node = (id, type, path) => ({ id, type, path })
  const contains = (from, to) => ({ from, to, type: 'contains', count: 1, via: [] })

  it('moves a part whose file is in a layer under that layer, and leaves every other part', () => {
    const parts = [
      part(
        [
          node('collection:events', 'collection', 'src/modules/events/cms/events.ts'),
          node('business-rule:a', 'business-rule', 'src/modules/events/domain/rule.test.ts'),
          node('endpoint:act', 'endpoint', 'src/modules/events/server.ts'),
          node('note:n', 'note', 'src/modules/events/README.md'),
          node('screen:s', 'screen', 'src/app/(frontend)/events/page.tsx'),
          node('collection:orphan', 'collection', 'src/modules/events/cms'),
          node('business-rule:t', 'business-rule', 'src/modules/news/data/only.test.ts'),
        ],
        [
          'collection:events',
          'business-rule:a',
          'endpoint:act',
          'note:n',
          'screen:s',
          'collection:orphan',
        ]
          .map((id) => contains('module:events', id))
          .concat(contains('module:news', 'business-rule:t')),
      ),
      layers,
    ]
    const placed = placeInLayers(parts, layers.layerIdOf)
    const parentOf = Object.fromEntries(
      placed
        .flatMap((p) => p.edges)
        .filter((e) => e.type === 'contains')
        .map((e) => [e.to, e.from]),
    )
    expect(parentOf['collection:events']).toBe('layer:events/cms')
    expect(parentOf['business-rule:a']).toBe('layer:events/domain')
    expect(parentOf['endpoint:act']).toBe('layer:events/entry')
    expect(parentOf['note:n']).toBe('module:events')
    expect(parentOf['screen:s']).toBe('module:events')
    expect(parentOf['layer:events/domain']).toBe('module:events')
    // its file is in a layer that holds only tests: no layer node, so the part stays with its area
    expect(parentOf['business-rule:t']).toBe('module:news')
  })

  it('keeps one parent for every part', () => {
    const parts = [
      part(
        [node('collection:events', 'collection', 'src/modules/events/ui/X.tsx')],
        [contains('module:events', 'collection:events')],
      ),
      layers,
    ]
    const edges = placeInLayers(parts, layers.layerIdOf).flatMap((p) => p.edges)
    expect(edges.filter((e) => e.type === 'contains' && e.to === 'collection:events')).toHaveLength(
      1,
    )
  })
})
