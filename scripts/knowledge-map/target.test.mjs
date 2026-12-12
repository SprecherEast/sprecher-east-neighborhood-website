import { describe, expect, it } from 'vitest'

import { portInstances } from '../architecture/model.mjs'
import { buildLayers } from './layers.mjs'
import { buildTargets } from './target.mjs'

// News has its storage port in code, implemented by data/ but not yet used by its use case;
// Events has none. A use case of each still imports its own data/ (L4).
const FILES = [
  'src/modules/news/domain/ports.ts',
  'src/modules/news/data/queries.ts',
  'src/modules/news/application/getPost.ts',
  'src/modules/news/server.ts',
  'src/modules/events/domain/rules.ts',
  'src/modules/events/data/queries.ts',
  'src/modules/events/application/getEvent.ts',
  'src/modules/events/server.ts',
  'src/platform/lib/index.ts',
  'src/modules/agents/cms/tools.ts',
]
const local = (file, resolved) => ({ file, specifier: resolved, resolved, typeOnly: false })
const SOURCES = [
  {
    file: 'src/modules/news/data/queries.ts',
    imports: [local('', 'src/modules/news/domain/ports.ts')],
  },
  {
    file: 'src/modules/news/application/getPost.ts',
    imports: [local('', 'src/modules/news/data/queries.ts')],
  },
  {
    file: 'src/modules/news/server.ts',
    imports: [local('', 'src/modules/news/data/queries.ts')],
  },
  {
    file: 'src/modules/events/application/getEvent.ts',
    imports: [local('', 'src/modules/events/data/queries.ts')],
  },
]
const ownerOf = (file) => {
  const area = file.match(/^src\/modules\/([^/]+)\//)?.[1]
  if (area) return { id: `module:${area}`, top: `module:${area}` }
  return file.startsWith('src/platform/lib/')
    ? { id: 'platform-area:lib', top: 'platform-area:lib' }
    : null
}
const exists = (path) => FILES.includes(path) || FILES.some((f) => f.startsWith(`${path}/`))
const finding = (rule, file, target, area, extra = {}) => ({
  rule,
  file,
  target,
  area,
  group: 'business',
  location: `${file} imports ${target}`,
  replacement: 'the rule’s replacement',
  ...extra,
})
const FINDINGS = [
  finding(
    'L4',
    'src/modules/news/application/getPost.ts',
    'src/modules/news/data/queries.ts',
    'news',
  ),
  finding(
    'L4',
    'src/modules/events/application/getEvent.ts',
    'src/modules/events/data/queries.ts',
    'events',
  ),
  finding('L3', 'src/modules/events/application/getEvent.ts', 'next/headers', 'events'),
  finding('L1', 'src/modules/events/domain/rules.ts', 'node:crypto', 'events'),
]

const build = (findings = FINDINGS, given = {}) =>
  buildTargets({
    findings,
    sources: SOURCES,
    read: () => '',
    exists,
    ownerOf,
    layerIdOf: buildLayers({ files: FILES, ownerOf }).layerIdOf,
    ...given,
  })

const line = (result, from, to, type) =>
  result.edges.find((e) => e.from === from && e.to === to && e.type === type)

describe('buildTargets: the to-build layer (#1707, decision 0026 3.3 steps 5 and 6)', () => {
  const result = build()

  it('makes a port node for every port whose area is in the repository, under its home', () => {
    const ids = result.nodes.map((n) => n.id)
    expect(ids).toContain('port:storage:news')
    expect(ids).toContain('port:storage:events')
    expect(ids).toContain('port:request-context')
    // no Accounts area in this repository, so no Accounts storage port
    expect(ids).not.toContain('port:storage:accounts')
    expect(result.nodes.find((n) => n.id === 'port:storage:news')).toMatchObject({
      type: 'port',
      name: 'News: Storage port',
      path: 'src/modules/news/domain/ports.ts',
    })
    // a port not in code yet opens the folder it will live in
    expect(result.nodes.find((n) => n.id === 'port:storage:events').path).toBe(
      'src/modules/events/domain',
    )
    expect(line(result, 'layer:events/domain', 'port:storage:events', 'contains')).toBeDefined()
  })

  it('derives the lines of a to-remove finding: the use cases use the port, data access implements it, the composition binds it', () => {
    for (const [from, type] of [
      ['layer:events/application', 'uses'],
      ['layer:events/data', 'implements'],
      ['layer:events/entry', 'binds'],
    ])
      expect(line(result, from, 'port:storage:events', type)).toMatchObject({ planned: true })
  })

  it('draws a port that exists in code, imported by data/, as a real line; its use is still to build', () => {
    expect(line(result, 'layer:news/data', 'port:storage:news', 'implements')).not.toHaveProperty(
      'planned',
    )
    expect(line(result, 'layer:news/application', 'port:storage:news', 'uses')).toMatchObject({
      planned: true,
    })
  })

  it('counts a use through a barrel beside the port’s file as real, and only when the barrel re-exports it', () => {
    const barrel = 'src/modules/news/domain/index.ts'
    const sources = [
      ...SOURCES,
      { file: 'src/modules/news/application/listPosts.ts', imports: [local('', barrel)] },
    ]
    const uses = (text) =>
      line(
        build(FINDINGS, { sources, read: (file) => (file === barrel ? text : '') }),
        'layer:news/application',
        'port:storage:news',
        'uses',
      )
    expect(uses("export * from './ports'")).not.toHaveProperty('planned')
    expect(uses("export * from './rules'")).toMatchObject({ planned: true })
  })

  it('starts a line named by an area’s folder at the area, not at its entry files', () => {
    expect(
      line(result, 'module:events', 'port:suggestion-intake:events', 'implements'),
    ).toBeDefined()
    expect(line(result, 'layer:events/entry', 'port:suggestion-intake:events', 'implements')).toBe(
      undefined,
    )
  })

  it('counts a finding read from a generated page (a plugin-made content type) at its area', () => {
    const page = finding('D3', 'docs/reference/content-types/x.md', 'collection:posts', 'agents')
    const { edges } = build([page])
    expect(line({ edges }, 'module:agents', 'port:suggestion-intake:news', 'uses')).toBeDefined()
  })

  it('adds the parts holding the findings as users of a port that takes them from its findings', () => {
    expect(line(result, 'layer:events/application', 'port:request-context', 'uses')).toMatchObject({
      planned: true,
    })
  })

  it('names on each finding the ports that replace it; one with none keeps its rule’s replacement', () => {
    expect(result.findings.map((f) => [f.rule, f.area, f.resolvedBy])).toEqual([
      ['L4', 'news', ['port:storage:news']],
      ['L4', 'events', ['port:storage:events']],
      ['L3', 'events', ['port:request-context']],
      ['L1', 'events', []],
    ])
    expect(result.errors).toEqual([])
  })

  it('lists every port with what it resolves', () => {
    expect(result.targets.find((t) => t.id === 'port:storage:news')).toMatchObject({
      key: 'storage',
      area: 'news',
      exists: true,
      replaces: [12, 14, 15],
      findings: 1,
      locations: 1,
      rules: { L4: 1 },
    })
    expect(result.targets.find((t) => t.id === 'port:storage:events').exists).toBe(false)
  })

  it('says in the port’s details how many violations it resolves (#1766)', () => {
    const port = result.nodes.find((n) => n.id === 'port:storage:news')
    expect(port.facts.find((f) => f.label === 'Resolves').value).toBe('1 to-remove violation')
  })

  it('fails when a to-remove finding has neither a port nor a replacement', () => {
    const lost = finding('L1', 'src/modules/events/domain/rules.ts', 'node:fs', 'events', {
      replacement: null,
    })
    expect(build([lost]).errors).toEqual([
      expect.objectContaining({ rule: 'FINDING-NO-REPLACEMENT', node: lost.file }),
    ])
  })

  it('does not fail a finding with no replacement of its own when a port replaces it', () => {
    const [ported] = FINDINGS
    const result = build([{ ...ported, replacement: null }])
    expect(result.findings[0].resolvedBy).toEqual(['port:storage:news'])
    expect(result.errors).toEqual([])
  })

  it('draws one port per instance of the model', () => {
    const instances = portInstances().filter((p) => ['news', 'events', null].includes(p.area))
    const kernel = instances.filter((p) => p.home === 'src/platform/lib')
    // the kernel's ports sit in the shared kernel, which this repository has
    for (const p of kernel) expect(result.nodes.map((n) => n.id)).toContain(p.id)
  })
})
