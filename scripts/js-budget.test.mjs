import { describe, expect, it } from 'vitest'

import {
  budgetsFrom,
  compareWithBudgets,
  firstLoadByRoute,
  pageRoutes,
  reportLines,
  summaryTable,
} from './js-budget.mjs'

// A tiny analyzer export (`next analyze export`, one record per line): two routes, each with a
// bootstrap group, a group the page renders, and a lazy (`async`) group that must not count.
const part = (route, file, compressed) => ({
  type: 'part',
  route,
  filename: file,
  source_path: `src/${file}`,
  size: compressed * 3,
  compressed_size: compressed,
})
const group = (route, kind, outputs) => ({ type: 'group', route, kind, outputs })
const client = (name) => `[client-fs]/_next/static/chunks/${name}.js`
const route = (name, groups = 'exact') => ({
  type: 'route',
  route: name,
  coverage: { entries: 'exact', groups },
})

const records = [
  { type: 'meta', schema_version: 1 },
  { type: 'module', ident: 'x' },
  route('/'),
  part('/', client('runtime'), 100),
  part('/', client('runtime'), 50),
  part('/', client('page'), 200),
  part('/', client('lazy'), 900),
  part('/', '[client-fs]/_next/static/chunks/page.css', 70),
  part('/', '[output]/.next/server/chunks/ssr/page.js', 5000),
  group('/', 'bootstrap', [client('runtime')]),
  group('/', 'render_dependent', [client('page'), '[client-fs]/_next/static/chunks/page.css']),
  group('/', 'render_dependent', [client('page')]),
  group('/', 'async', [client('lazy')]),
  route('/posts/[slug]'),
  part('/posts/[slug]', client('runtime'), 150),
  part('/posts/[slug]', client('post'), 1200),
  group('/posts/[slug]', 'bootstrap', [client('runtime')]),
  group('/posts/[slug]', 'render_dependent', [client('post')]),
  route('/api/version'),
]

describe('pageRoutes', () => {
  it('keeps the pages of the routes reference and folds a parallel slot into its address', () => {
    const rows = [
      { url: '/', kind: 'page' },
      { url: '/api/version', kind: 'route handler' },
      { url: '/roadmap', kind: 'page' },
      { url: '/roadmap/@modal', kind: 'page' },
      { url: '/roadmap/@modal/(.)[number]', kind: 'page' },
    ]
    expect([...pageRoutes(rows)].sort()).toEqual(['/', '/roadmap', '/roadmap/(.)[number]'])
  })
})

describe('firstLoadByRoute', () => {
  it('sums the compressed client JavaScript a page loads first, not lazy parts, CSS or server code', async () => {
    const measured = await firstLoadByRoute(records, new Set(['/', '/posts/[slug]']))
    expect(measured).toEqual({ '/': 350, '/posts/[slug]': 1350 })
  })

  it('measures only the routes it is given', async () => {
    expect(await firstLoadByRoute(records, new Set(['/posts/[slug]']))).toEqual({
      '/posts/[slug]': 1350,
    })
  })

  it('refuses a route the analyzer gave no chunk groups for, rather than counting zero', async () => {
    await expect(firstLoadByRoute([route('/', 'unknown')], new Set(['/']))).rejects.toThrow(
      'no chunk groups for /',
    )
  })

  it('refuses a page the analyzer never saw', async () => {
    await expect(firstLoadByRoute(records, new Set(['/faq']))).rejects.toThrow(
      'did not report /faq',
    )
  })

  it('refuses an export of another schema', async () => {
    await expect(
      firstLoadByRoute([{ type: 'meta', schema_version: 2 }], new Set(['/'])),
    ).rejects.toThrow('schema 2')
  })
})

describe('budgetsFrom', () => {
  it('adds the margin and rounds up to a whole kB', () => {
    expect(budgetsFrom({ '/': 100_000, '/faq': 100_001 }, 2)).toEqual({ '/': 102, '/faq': 103 })
  })
})

describe('compareWithBudgets', () => {
  const budget = { marginPercent: 2, routes: { '/': 102, '/faq': 300, '/old': 50 } }

  it('finds the pages over budget, without a budget, gone, and well under', () => {
    const result = compareWithBudgets({ '/': 102_001, '/faq': 200_000, '/new': 10_000 }, budget)
    expect(result.over.map((row) => row.route)).toEqual(['/'])
    expect(result.unbudgeted).toEqual(['/new'])
    expect(result.gone).toEqual(['/old'])
    expect(result.canLower.map((row) => row.route)).toEqual(['/faq'])
    expect(result.passed).toBe(false)
  })

  it('passes when every page is within its budget', () => {
    const result = compareWithBudgets(
      { '/': 102_000, '/faq': 299_000 },
      {
        marginPercent: 2,
        routes: { '/': 102, '/faq': 300 },
      },
    )
    expect(result.passed).toBe(true)
    expect(result.canLower).toEqual([])
  })
})

describe('reportLines', () => {
  it('names the page, its size, its budget and how to fix it', () => {
    const result = compareWithBudgets(
      { '/posts/[slug]': 476_400 },
      {
        marginPercent: 2,
        routes: { '/posts/[slug]': 475 },
      },
    )
    const text = reportLines(result).join('\n')
    expect(text).toContain('/posts/[slug] loads 476.4 kB of JavaScript, over its budget of 475 kB')
    expect(text).toContain('next/dynamic')
    expect(text).toContain('#2035')
    expect(text).toContain('raise its budget in scripts/js-budget.json')
  })

  it('says how to add a new page and drop a removed one', () => {
    const result = compareWithBudgets({ '/new': 1000 }, { marginPercent: 2, routes: { '/old': 5 } })
    const text = reportLines(result).join('\n')
    expect(text).toContain('/new has no budget')
    expect(text).toContain('/old has a budget but no page')
  })

  it('ends with one summary line', () => {
    const result = compareWithBudgets({ '/': 1000 }, { marginPercent: 2, routes: { '/': 2 } })
    expect(reportLines(result).at(-1)).toBe('JavaScript budget: passed, 1 page within budget')
  })
})

describe('summaryTable', () => {
  it('lists every page with its size, budget and room left, biggest first', () => {
    const result = compareWithBudgets(
      { '/': 1000, '/faq': 1500 },
      {
        marginPercent: 2,
        routes: { '/': 2, '/faq': 2 },
      },
    )
    const table = summaryTable(result)
    expect(table).toContain('| `/faq` | 1.5 kB | 2 kB | 0.5 kB |')
    expect(table.indexOf('/faq')).toBeLessThan(table.indexOf('| `/` |'))
  })
})
