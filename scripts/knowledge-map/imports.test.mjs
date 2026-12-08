import { describe, expect, it } from 'vitest'

import { buildImports } from './imports.mjs'
import { buildLayers } from './layers.mjs'
import { readWith } from './fixture.mjs'
import { readSourceImports } from './sourceImports.mjs'

const ownerOf = (file) => {
  const match = /^src\/(modules|platform)\/([^/]+)\//.exec(file)
  if (!match) return null
  const type = match[1] === 'modules' ? 'module' : 'platform-area'
  return { id: `${type}:${match[2]}`, top: `${type}:${match[2]}` }
}

const texts = {
  'src/modules/events/ui/Card.tsx': [
    "import { z } from 'zod'",
    "import { x } from '@/platform/lib/getURL'",
    "import { Button } from '@/platform/lib/other'",
    "import type { Rule } from '../domain/rule'",
    "import { y } from '../application/list'",
    "import { s } from '../ui/Other'",
  ].join('\n'),
  'src/modules/events/domain/rule.ts': [
    "import { z } from 'zod'",
    "import type { Post } from '@/modules/news/index'",
    "import type { T } from '@/platform/lib/types'",
  ].join('\n'),
  'src/modules/events/application/list.ts': "import type { Rule } from '../domain/rule'",
  'src/modules/events/ui/Other.tsx':
    "import { l } from 'not-a-dependency'\nimport { t } from 'toString'",
  'src/platform/lib/getURL.ts': "import { z } from 'zod'\nimport { a } from '@/platform/lib/other'",
  'src/platform/lib/other.ts': "import { u } from '@/platform/ui/Z'",
  'src/payload.config.ts':
    "import { sqliteAdapter } from '@payloadcms/db-sqlite'\nimport { Z } from '@/platform/ui/Z'",
  'src/modules/events/ui/Card.test.tsx': "import { v } from 'vitest'",
  'src/modules/events/ui/Card.stories.tsx': "import { s } from 'storybook'",
  'src/platform/theme/testing/fontFaces.ts':
    "import { f } from 'font-tool'\nimport { n } from '@/modules/news/server'",
}
const files = [
  ...Object.keys(texts),
  'src/modules/news/index.ts',
  'src/modules/news/server.ts',
  'src/platform/lib/types.ts',
  'src/platform/ui/Z.tsx',
]
const read = readWith(texts)
const dependencies = {
  zod: '^4.1.0',
  '@payloadcms/db-sqlite': '3.91.0',
  unused: '1.0.0',
  vitest: '4.0.0',
  storybook: '9.0.0',
  'font-tool': '1.0.0',
}
const areaIds = ['module:events', 'module:news', 'platform-area:lib', 'platform-area:ui']
const { layerIdOf } = buildLayers({ files, ownerOf })
const { nodes, edges } = buildImports({
  sources: readSourceImports({ files, read }),
  dependencies,
  ownerOf,
  areaIds,
  siteId: 'site:sprecher-east',
  layerIdOf,
})
const edge = (from, to, type = 'uses') =>
  edges.find((e) => e.from === from && e.to === to && e.type === type)

describe('buildImports: libraries', () => {
  it('makes a library node of each runtime dependency the source imports, with its version', () => {
    expect(nodes.filter((n) => n.type === 'library').map((n) => n.id)).toEqual([
      'library:@payloadcms/db-sqlite',
      'library:zod',
    ])
    expect(nodes.find((n) => n.id === 'library:zod')).toMatchObject({
      type: 'library',
      path: 'package.json',
      facts: [{ label: 'Version', value: '^4.1.0' }],
    })
  })

  it('marks a library whose package family the rules keep in the adapter layers, and no other', () => {
    // Payload's family is allowed only in data/, cms/, the platform and the config (record 0026, 2.1): the map
    // never folds such a library into its foundation, since its lines are what the refactoring removes (#1753)
    expect(nodes.find((n) => n.id === 'library:@payloadcms/db-sqlite')).toMatchObject({
      adapterOnly: true,
    })
    expect(nodes.find((n) => n.id === 'library:zod')).not.toHaveProperty('adapterOnly')
  })

  it('ignores test, story and testing-folder files, so a test-only package is no library', () => {
    const ids = nodes.map((n) => n.id)
    for (const name of ['vitest', 'storybook', 'font-tool'])
      expect(ids).not.toContain(`library:${name}`)
    expect(edge('platform-area:theme', 'module:news')).toBeUndefined()
  })

  it('makes a library only of a package that package.json lists, by its own name', () => {
    expect(nodes.map((n) => n.id)).not.toContain('library:not-a-dependency')
    expect(nodes.map((n) => n.id)).not.toContain('library:toString')
  })

  it('holds the libraries in a group under the site, each in the cluster of its purpose', () => {
    expect(edge('site:sprecher-east', 'group:libraries', 'contains')).toBeDefined()
    expect(edge('group:libraries', 'group:libraries/validation', 'contains')).toBeDefined()
    expect(edge('group:libraries/validation', 'library:zod', 'contains')).toBeDefined()
    expect(edge('group:libraries/sql', 'library:@payloadcms/db-sqlite', 'contains')).toBeDefined()
    expect(edge('group:libraries', 'library:zod', 'contains')).toBeUndefined()
  })

  it('makes a cluster only of a purpose some imported library has, named as the taxonomy names it', () => {
    expect(nodes.filter((n) => n.id.startsWith('group:libraries/')).map((n) => n.id)).toEqual([
      'group:libraries/sql',
      'group:libraries/validation',
    ])
    expect(nodes.find((n) => n.id === 'group:libraries/sql')).toMatchObject({
      type: 'group',
      name: 'SQL',
      path: 'scripts/architecture/purposes.mjs',
      module: 'group:libraries',
    })
    expect(nodes.find((n) => n.id === 'library:zod')).toMatchObject({ module: 'group:libraries' })
  })

  it('puts a library with no purpose in an Unsorted cluster, and reports it as a gap', () => {
    const built = buildImports({
      sources: [{ file: 'src/platform/lib/a.ts', imports: [{ package: 'left-pad' }] }],
      dependencies: { 'left-pad': '1.0.0' },
      ownerOf,
      areaIds,
      siteId: 'site:sprecher-east',
      layerIdOf: () => null,
    })
    expect(
      built.edges.find((e) => e.from === 'group:libraries/unsorted' && e.to === 'library:left-pad'),
    ).toBeDefined()
    expect(built.nodes.find((n) => n.id === 'group:libraries/unsorted')).toMatchObject({
      name: 'Unsorted',
    })
    expect(built.gaps).toEqual([
      {
        kind: 'library-unsorted',
        node: 'library:left-pad',
        message: 'left-pad has no purpose: add it to one in scripts/architecture/purposes.mjs',
      },
    ])
  })
})

describe('buildImports: area lines, the sums', () => {
  it('has an area use a library, counting the files, and leaves out tests', () => {
    expect(edge('module:events', 'library:zod')).toMatchObject({ count: 2, typeOnly: false })
    expect(edge('platform-area:lib', 'library:zod')).toMatchObject({ count: 1 })
    expect(edge('site:sprecher-east', 'library:@payloadcms/db-sqlite')).toBeDefined()
  })

  it('has an area use the platform area or module it imports, but not itself, counting imports', () => {
    expect(edge('module:events', 'platform-area:lib')).toMatchObject({ count: 3 })
    expect(edge('module:events', 'module:news')).toMatchObject({ count: 1, typeOnly: true })
    expect(edge('platform-area:lib', 'platform-area:lib')).toBeUndefined()
    expect(edge('platform-area:lib', 'platform-area:ui')).toMatchObject({ count: 1 })
  })

  it('is type-only only when every import it sums is type-only', () => {
    // one value and one type import of the lib area from events/ui and events/domain
    expect(edge('module:events', 'platform-area:lib').typeOnly).toBe(false)
  })

  it('does not count the site root as using an area', () => {
    expect(edge('site:sprecher-east', 'platform-area:ui')).toBeUndefined()
  })

  it('lines between layers add up to the area line', () => {
    const sum = (prefix, to) =>
      edges
        .filter((e) => e.type === 'uses' && e.from.startsWith(prefix) && e.to === to)
        .reduce((n, e) => n + e.count, 0)
    expect(sum('layer:events/', 'platform-area:lib')).toBe(
      edge('module:events', 'platform-area:lib').count,
    )
    expect(sum('layer:events/', 'library:zod')).toBe(edge('module:events', 'library:zod').count)
  })
})

describe('buildImports: layer lines', () => {
  it('has a layer use a layer of its own area, with the count and the type-only flag', () => {
    expect(edge('layer:events/ui', 'layer:events/domain')).toMatchObject({
      count: 1,
      typeOnly: true,
    })
    expect(edge('layer:events/ui', 'layer:events/application')).toMatchObject({
      count: 1,
      typeOnly: false,
    })
    expect(edge('layer:events/application', 'layer:events/domain')).toMatchObject({
      typeOnly: true,
    })
  })

  it('does not draw a layer onto itself', () => {
    expect(edge('layer:events/ui', 'layer:events/ui')).toBeUndefined()
  })

  it('has a layer use a platform area and a library', () => {
    expect(edge('layer:events/ui', 'platform-area:lib')).toMatchObject({
      count: 2,
      typeOnly: false,
    })
    expect(edge('layer:events/domain', 'platform-area:lib')).toMatchObject({
      count: 1,
      typeOnly: true,
    })
    expect(edge('layer:events/ui', 'library:zod')).toMatchObject({ count: 1, typeOnly: false })
  })

  it("has a layer use another area's layer, the entry files it names", () => {
    expect(edge('layer:events/domain', 'layer:news/entry')).toMatchObject({
      count: 1,
      typeOnly: true,
    })
  })

  it('draws no layer line from a platform area or the app shell', () => {
    expect(edges.filter((e) => e.type === 'uses' && e.from.startsWith('layer:platform'))).toEqual(
      [],
    )
    expect(edges.filter((e) => e.type === 'uses' && e.from === 'site:sprecher-east')).toHaveLength(
      1,
    )
  })

  it('resolves a relative import, which the old reading missed', () => {
    expect(edge('layer:events/ui', 'layer:events/domain')).toBeDefined()
  })
})

describe('buildImports: the rules a line breaks (#1696)', () => {
  // A stand-in for the findings: the domain file's import of the other area breaks "X1"
  const rulesOf = (file, imported) =>
    file === 'src/modules/events/domain/rule.ts' && imported.specifier === '@/modules/news/index'
      ? ['X1']
      : []
  const marked = buildImports({
    sources: readSourceImports({ files, read }),
    dependencies,
    ownerOf,
    areaIds,
    siteId: 'site:sprecher-east',
    layerIdOf,
    rulesOf,
  }).edges.filter((e) => e.rules)

  it('puts the rules and the file on the layer line and the area line the import adds to', () => {
    expect(marked.map((e) => [e.from, e.to, e.rules, e.files])).toEqual([
      ['module:events', 'module:news', ['X1'], ['src/modules/events/domain/rule.ts']],
      ['layer:events/domain', 'layer:news/entry', ['X1'], ['src/modules/events/domain/rule.ts']],
    ])
  })

  it('leaves every line plain when no rules are given', () => {
    expect(edges.filter((e) => e.rules)).toEqual([])
  })
})
