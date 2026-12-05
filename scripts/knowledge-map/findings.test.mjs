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
    ['G7', 'src/platform/ui/AdminBar.tsx -> @payloadcms/admin-bar'],
    ['G10', 'src/app/sitemap.ts -> src/platform/payload/documentHref.ts'],
    ['L1', 'src/modules/news/domain/hash.ts -> node:crypto'],
    ['L2', 'src/modules/news/domain/queries.ts -> Local API arguments'],
    ['L3', 'src/modules/news/use-cases/getPost.ts -> next/headers'],
    ['L4', 'src/modules/news/use-cases/getPost.ts -> src/modules/news/data/queries.ts'],
    ['L6', 'src/modules/news/data/queries.ts -> next/cache'],
    ['L8', 'src/modules/news/cms/populateAuthors.ts -> payload.findByID'],
    ['L10', 'src/modules/news/ui/Card.tsx -> src/modules/news/data/queries.ts'],
    ['L12', 'src/modules/news/server.ts -> src/modules/news/data/queries.ts'],
    ['D2', 'src/modules/news/cms/posts.ts -> collection:users'],
    ['D3', 'src/modules/news/cms/populateAuthors.ts -> collection:users'],
  ])('%s finds exactly its one break', (rule, only) => {
    expect(of(rule)).toEqual([only])
  })

  it('G9 finds the service, not data/ (allowed) or the composition root', () => {
    expect(of('G9')).toEqual(['src/platform/seo/meta.ts -> src/payload-types.ts'])
  })

  it('has a test above for every new rule', () => {
    const tested = new Set(findings.map((f) => f.rule))
    expect(
      RULES.filter((r) => r.status === 'new')
        .map((r) => r.id)
        .filter((id) => !tested.has(id)),
    ).toEqual([])
  })

  it('gives each finding its mark, replacement, place and detail', () => {
    expect(findings.find((f) => f.rule === 'L4')).toEqual({
      rule: 'L4',
      mark: 'N',
      file: 'src/modules/news/use-cases/getPost.ts',
      target: 'src/modules/news/data/queries.ts',
      detail: 'import',
      group: 'business',
      area: 'news',
      replacement: RULES.find((r) => r.id === 'L4').replacement,
    })
    expect(findings.find((f) => f.rule === 'G6')).toMatchObject({
      mark: 'P',
      group: 'kernel',
      area: 'lib',
    })
    expect(findings.find((f) => f.rule === 'D2')).toMatchObject({
      detail: 'authors (many)',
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
        slugs: ['media', 'posts', 'users'],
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
    const file = 'src/modules/news/use-cases/getPost.ts'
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
    const marked = parts.flatMap((p) => p.edges).filter((e) => e.rules)
    expect(marked.map((e) => [e.from, e.to, e.rules, e.files])).toEqual([
      ['collection:posts', 'collection:users', ['D2'], ['src/modules/news/cms/posts.ts']],
      ['job:populate', 'collection:users', ['D3'], ['src/modules/news/cms/populateAuthors.ts']],
    ])
  })
})
