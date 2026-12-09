import { describe, expect, it } from 'vitest'

import { RULES } from '../architecture/model.mjs'
import { buildFindings, lineRulesOf, withDataRules } from './findings.mjs'
import { CONTENT_TYPES, FILES, read } from './findingsFixture.mjs'
import { readPayloadUses } from './payloadUses.mjs'
import { readSourceImports } from './sourceImports.mjs'

const findings = buildFindings({
  sources: readSourceImports({ files: FILES, read }),
  payloadUses: readPayloadUses({ files: FILES, read }),
  contentTypes: CONTENT_TYPES,
})
const of = (rule) => findings.filter((f) => f.rule === rule).map((f) => `${f.file} -> ${f.target}`)

describe('the to-remove findings, one match and one near miss per new rule', () => {
  it.each([
    ['G6', 'src/platform/lib/anchor.ts -> payload/shared'],
    ['G10', 'src/app/sitemap.ts -> src/platform/payload/documentHref.ts'],
    ['L1', 'src/modules/news/domain/hash.ts -> node:crypto'],
    ['L2', 'src/modules/news/domain/queries.ts -> Local API arguments'],
    ['L4', 'src/modules/news/application/getPost.ts -> src/modules/news/data/queries.ts'],
    ['L6', 'src/modules/news/data/queries.ts -> next/cache'],
    ['L7', 'src/modules/news/cms/revalidate.ts -> next/cache'],
    ['L8', 'src/modules/news/cms/populateAuthors.ts -> payload.findByID'],
    ['L10', 'src/modules/news/ui/Card.tsx -> src/modules/news/data/queries.ts'],
  ])('%s finds exactly its one violation', (rule, only) => {
    expect(of(rule)).toEqual([only])
  })

  it('G7 finds a Payload package and a platform service, not the kernel, Next.js or a generated file', () => {
    expect(of('G7')).toEqual([
      'src/platform/ui/AdminBar.tsx -> @payloadcms/admin-bar',
      'src/platform/ui/Preview.tsx -> src/platform/payload/documentHref.ts',
    ])
  })

  it('L3 finds Next.js and the build guard in a use case, not the guard in data/ (L6 near miss)', () => {
    expect(of('L3')).toEqual([
      'src/modules/news/application/getPost.ts -> next/headers',
      'src/modules/news/application/getPost.ts -> server-only',
    ])
  })

  // Owner decision 2026-12-06 (#1766): L12 covers every entry file that can export a raw read
  it('L12 finds a raw data/ read in server.ts and in actions.ts, not the use case', () => {
    expect(of('L12')).toEqual([
      'src/modules/news/actions.ts -> src/modules/news/data/queries.ts',
      'src/modules/news/server.ts -> src/modules/news/data/queries.ts',
    ])
  })

  // Owner decision 2026-12-06 (#1766): the build guard in business code is a real violation that
  // needs only a one-line change, so it is tagged as a quick fix, not set apart
  it('tags the build guard in a use case as a quick fix, and nothing else', () => {
    expect(
      findings.filter((f) => f.quickFix).map((f) => `${f.rule} ${f.file} -> ${f.target}`),
    ).toEqual(['L3 src/modules/news/application/getPost.ts -> server-only'])
  })

  it('D2 finds links to another area and to the content base, each field once, even two types in one file', () => {
    expect(
      findings.filter((f) => f.rule === 'D2').map((f) => [f.file, f.target, f.detail]),
    ).toEqual([
      ['src/modules/events/cms/events.ts', 'collection:categories', 'events: categories (many)'],
      ['src/modules/news/cms/posts.ts', 'collection:categories', 'posts: categories (many)'],
      ['src/modules/news/cms/posts.ts', 'collection:users', 'posts: authors (many)'],
      [
        'src/modules/site/cms/navGlobal.ts',
        'collection:posts',
        'footer: navItems[].link.reference (one)',
      ],
      [
        'src/modules/site/cms/navGlobal.ts',
        'collection:posts',
        'header: navItems[].link.reference (one)',
      ],
    ])
  })

  it('D2 gives each field its own location, keyed on its content type, not its file', () => {
    const locations = findings.filter((f) => f.rule === 'D2').map((f) => f.location)
    expect(new Set(locations).size).toBe(5)
  })

  it('D3 finds operations on another area’s or the content base’s type, not a relation field or its own type', () => {
    expect(of('D3')).toEqual([
      'src/modules/news/cms/populateAuthors.ts -> collection:users',
      'src/modules/news/data/queries.ts -> collection:categories',
    ])
    expect(
      findings.filter((f) => f.file === 'src/modules/events/cms/events.ts').map((f) => f.rule),
    ).toEqual(['D2'])
  })

  it('counts nothing in a generated file, and gives one location to the rules one spot violates', () => {
    expect(findings.filter((f) => f.file === 'src/platform/ui/registry.ts')).toEqual([])
    const hook = findings.filter((f) => f.file === 'src/modules/news/cms/populateAuthors.ts')
    expect(hook.map((f) => [f.rule, f.location])).toEqual([
      ['L8', 'src/modules/news/cms/populateAuthors.ts:1'],
      ['D3', 'src/modules/news/cms/populateAuthors.ts:1'],
    ])
  })

  it('G9 finds the service, not data/ (allowed) or the composition root', () => {
    expect(of('G9')).toEqual(['src/platform/seo/meta.ts -> src/payload-types.ts'])
  })

  it('has a test above for every new or baselined rule', () => {
    const tested = new Set(findings.map((f) => f.rule))
    expect(
      RULES.filter((r) => r.status !== 'enforced')
        .map((r) => r.id)
        .filter((id) => !tested.has(id)),
    ).toEqual([])
  })

  it('gives each finding its mark, replacement, location and detail', () => {
    expect(findings.find((f) => f.rule === 'L4')).toEqual({
      rule: 'L4',
      mark: 'B',
      file: 'src/modules/news/application/getPost.ts',
      target: 'src/modules/news/data/queries.ts',
      detail: 'import',
      location: 'src/modules/news/application/getPost.ts imports src/modules/news/data/queries.ts',
      quickFix: false,
      group: 'business',
      area: 'news',
      replacement: RULES.find((r) => r.id === 'L4').replacement,
    })
    expect(findings.find((f) => f.rule === 'G6')).toMatchObject({
      mark: 'B',
      group: 'kernel',
      area: 'lib',
    })
    expect(findings.find((f) => f.rule === 'D2' && f.target === 'collection:users')).toMatchObject({
      detail: 'posts: authors (many)',
      area: 'news',
    })
    expect(findings.find((f) => f.rule === 'L8').detail).toBe('line 1')
  })

  it('ignores a call whose content type could be any of them', () => {
    const wide = [
      {
        file: 'src/modules/news/cms/sweep.ts',
        line: 1,
        kind: 'payload-call',
        operation: 'payload.delete',
        slugs: ['categories', 'events', 'media', 'posts', 'users'],
      },
    ]
    const found = buildFindings({ sources: [], payloadUses: wide, contentTypes: CONTENT_TYPES })
    expect(found.filter((f) => f.file === wide[0].file).map((f) => f.rule)).toEqual(['L8'])
  })

  it('is sorted by the record order of rules, then file and target', () => {
    const order = RULES.map((r) => r.id)
    const keys = findings.map((f) => [order.indexOf(f.rule), f.file, f.target, f.detail])
    expect(keys).toEqual(
      [...keys].sort(
        (a, b) =>
          a[0] - b[0] ||
          (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) ||
          (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0),
      ),
    )
  })
})

describe('the lines the findings mark', () => {
  it('gives an import the rules it breaks, and none to an allowed one', () => {
    const rulesOf = lineRulesOf(findings)
    const file = 'src/modules/news/application/getPost.ts'
    expect(
      rulesOf(file, { specifier: '../data/queries', resolved: 'src/modules/news/data/queries.ts' }),
    ).toEqual(['L4'])
    expect(
      rulesOf(file, { specifier: '../domain/post', resolved: 'src/modules/news/domain/post.ts' }),
    ).toEqual([])
  })

  it('marks a relation field line with D2 and a read line of another area with D3', () => {
    const tool = {
      id: 'job:populate',
      type: 'job',
      name: 'populate',
      path: 'src/modules/news/cms/populateAuthors.ts',
    }
    const parts = withDataRules(
      [
        CONTENT_TYPES,
        {
          nodes: [tool],
          edges: [
            { from: 'job:populate', to: 'collection:users', type: 'reads', count: 1, via: [] },
            { from: 'job:populate', to: 'collection:posts', type: 'reads', count: 1, via: [] },
          ],
        },
      ],
      findings,
    )
    const marked = parts
      .flatMap((p) => p.edges)
      .filter((e) => e.rules && ['collection:posts', 'job:populate'].includes(e.from))
      .filter((e) => e.to === 'collection:users')
    expect(marked.map((e) => [e.from, e.to, e.rules, e.files])).toEqual([
      ['collection:posts', 'collection:users', ['D2'], ['src/modules/news/cms/posts.ts']],
      ['job:populate', 'collection:users', ['D3'], ['src/modules/news/cms/populateAuthors.ts']],
    ])
  })
})
