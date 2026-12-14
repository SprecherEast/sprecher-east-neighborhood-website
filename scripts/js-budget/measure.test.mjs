import { describe, expect, it } from 'vitest'

import { firstLoadByRoute, freshSnapshot, pageRoutes } from './measure.mjs'

// A tiny analyzer export (`next analyze export`, one record per line): two routes, each with a
// bootstrap group, a group the page renders, and a lazy (`async`) group that must not count.
const part = (route, file, compressed, source = 'a') => ({
  type: 'part',
  route,
  filename: file,
  source_path: `src/${source}.ts`,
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
const meta = { type: 'meta', schema_version: 1, snapshot_name: 'snap' }

const records = [
  meta,
  { type: 'module', ident: 'x' },
  route('/'),
  part('/', client('runtime'), 100, 'runtime'),
  part('/', client('runtime'), 50, 'react'),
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

  it('counts a module once per file when the export repeats its record', async () => {
    const repeated = [...records, part('/', client('page'), 200), part('/', client('page'), 200)]
    expect(await firstLoadByRoute(repeated, new Set(['/']))).toEqual({ '/': 350 })
  })

  it('measures only the routes it is given', async () => {
    expect(await firstLoadByRoute(records, new Set(['/posts/[slug]']))).toEqual({
      '/posts/[slug]': 1350,
    })
  })

  it('refuses a route the analyzer gave no chunk groups for, rather than counting zero', async () => {
    await expect(firstLoadByRoute([meta, route('/', 'unknown')], new Set(['/']))).rejects.toThrow(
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

  it('refuses an export with no meta record, whose schema is unknown', async () => {
    await expect(firstLoadByRoute(records.slice(1), new Set(['/']))).rejects.toThrow(
      'no meta record',
    )
  })

  it('refuses to measure no pages at all', async () => {
    await expect(firstLoadByRoute(records, new Set())).rejects.toThrow('no pages to measure')
  })

  it('refuses an export of another snapshot than the one checked for freshness', async () => {
    await expect(firstLoadByRoute(records, new Set(['/']), 'newer')).rejects.toThrow(
      'snapshot snap, not the newest, newer',
    )
    expect(await firstLoadByRoute(records, new Set(['/']), 'snap')).toEqual({ '/': 350 })
  })
})

describe('freshSnapshot', () => {
  const build = Date.parse('2026-12-14T18:55:18.855Z')
  const history = (createdAt) => ({ snapshots: [{ name: 'latest', createdAt }] })

  it('names the newest snapshot when it was written after the build', () => {
    expect(freshSnapshot(history('2026-12-14T18:55:20.806Z'), build)).toBe('latest')
  })

  it('refuses a snapshot older than the build, which would measure old code', () => {
    expect(() => freshSnapshot(history('2026-12-14T18:50:01.277Z'), build)).toThrow(
      'older than the build',
    )
  })

  it('refuses a build with no snapshot and says how to make one', () => {
    expect(() => freshSnapshot({ snapshots: [] }, build)).toThrow('npm run build -- --analyze')
  })
})
