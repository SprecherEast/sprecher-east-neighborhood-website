import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import { CONTENT_BASE } from '../architecture/model.mjs'
import { readDataLinks } from './dataLinks.mjs'
import { buildFindings } from './findings.mjs'

/*
 * The data links an owner declares in its contract (rule D2, #1778): a relation field pointing at
 * the shared content base's types is allowed once the base's contract lists it.
 */
const FILE = CONTENT_BASE.dataLinks
const scan = (text) => readDataLinks({ files: [FILE], read: () => text })
const owner = CONTENT_BASE.key

describe('the data links an owner declares', () => {
  it('reads each row of the list, with `as const`, `satisfies` or neither', () => {
    const rows = "[{ from: 'pages', field: 'layout{archive}.categories', to: 'categories' }]"
    const expected = [
      { owner, from: 'pages', field: 'layout{archive}.categories', to: 'categories' },
    ]

    expect(scan(`export const DATA_LINKS = ${rows} as const satisfies readonly Link[]`)).toEqual(
      expected,
    )
    expect(scan(`export const DATA_LINKS = ${rows} as const`)).toEqual(expected)
    expect(scan(`export const DATA_LINKS = ${rows}`)).toEqual(expected)
  })

  // An unreadable declaration declares nothing, so the link stays undeclared: the safe side
  it.each([
    ['a list that is not exported', "const DATA_LINKS = [{ from: 'a', field: 'b', to: 'c' }]"],
    ['another name', "export const LINKS = [{ from: 'a', field: 'b', to: 'c' }]"],
    ['a computed list', 'export const DATA_LINKS = rows()'],
    ['a row missing a part', "export const DATA_LINKS = [{ from: 'a', field: 'b' }]"],
    [
      'a part that is not a plain string',
      "export const DATA_LINKS = [{ from: a, field: 'b', to: 'c' }]",
    ],
    ['a quoted key', "export const DATA_LINKS = [{ 'from': 'a', field: 'b', to: 'c' }]"],
    ['a spread row', 'export const DATA_LINKS = [...rows]'],
  ])('declares nothing for %s', (_label, text) => {
    expect(scan(text)).toEqual([])
  })

  it('keeps the plain rows of a list that also holds one it cannot read', () => {
    const text = "export const DATA_LINKS = [...rows, { from: 'a', field: 'b', to: 'c' }]"
    expect(scan(text)).toEqual([{ owner, from: 'a', field: 'b', to: 'c' }])
  })

  it('reads nothing when the contract file is not there', () => {
    expect(readDataLinks({ files: [], read: () => 'never read' })).toEqual([])
  })

  it('reads exactly the list the code holds, so a row it can’t read fails here, not silently', async () => {
    const { DATA_LINKS } = await import('../../src/platform/payload/categoryLinks.ts')
    const links = readDataLinks({ files: [FILE], read: (file) => fs.readFileSync(file, 'utf8') })

    expect(links).toEqual(DATA_LINKS.map((link) => ({ owner, ...link })))
    expect(links).toContainEqual({ owner, from: 'events', field: 'categories', to: 'categories' })
  })
})

describe('rule D2 with the declared links', () => {
  const contentTypes = {
    nodes: [
      {
        id: 'collection:events',
        type: 'collection',
        name: 'events',
        module: 'module:events',
        path: 'src/modules/events/cms/events.ts',
      },
      {
        id: 'collection:posts',
        type: 'collection',
        name: 'posts',
        module: 'module:news',
        path: 'src/modules/news/cms/posts.ts',
      },
      {
        id: 'collection:categories',
        type: 'collection',
        name: 'categories',
        module: 'module:news',
        path: 'src/modules/news/cms/categories.ts',
      },
    ],
    edges: [
      {
        from: 'collection:events',
        to: 'collection:categories',
        type: 'references',
        via: ['categories (many)', 'other (one)'],
      },
      {
        from: 'collection:posts',
        to: 'collection:categories',
        type: 'references',
        via: ['categories (many)'],
      },
      {
        from: 'collection:events',
        to: 'collection:posts',
        type: 'references',
        via: ['categories (many)'],
      },
    ],
  }
  const d2 = (dataLinks) =>
    buildFindings({ sources: [], payloadUses: [], contentTypes, dataLinks })
      .filter((f) => f.rule === 'D2')
      .map((f) => `${f.detail} → ${f.target}`)
      .sort()

  it('counts every cross-owner field when nothing is declared', () => {
    expect(d2([])).toEqual([
      'events: categories (many) → collection:categories',
      'events: categories (many) → collection:posts',
      'events: other (one) → collection:categories',
      'posts: categories (many) → collection:categories',
    ])
  })

  it('allows exactly the declared field of the declared type, pointing at the declaring owner’s type', () => {
    const declared = [{ owner, from: 'events', field: 'categories', to: 'categories' }]
    // events → posts has a field of the same name, but posts are News's, not the base's
    expect(d2(declared)).toEqual([
      'events: categories (many) → collection:posts',
      'events: other (one) → collection:categories',
      'posts: categories (many) → collection:categories',
    ])
  })

  it('does not let an owner declare a link to a type it does not own', () => {
    const declared = [{ owner, from: 'events', field: 'categories', to: 'posts' }]
    expect(d2(declared)).toHaveLength(4)
  })
})
