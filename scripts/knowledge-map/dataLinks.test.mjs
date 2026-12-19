import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import { AREAS, CONTENT_BASE, areaDataLinksFile } from '../architecture/model.mjs'
import { readDataLinks, unownedDataLinks } from './dataLinks.mjs'
import { buildFindings } from './findings.mjs'

/*
 * The data links an owner declares in its contract (rule D2, #1778, #1879): a relation field
 * pointing at the shared content base's types, or at a type a business area owns, is allowed once
 * that owner's list declares it.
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

  it('reads each business area’s list from its own file, with the area as the owner', () => {
    const file = areaDataLinksFile('events')
    const text =
      "export const DATA_LINKS = [{ from: 'search', field: 'doc', to: 'events' }] as const"
    const read = (path) => (path === file ? text : '')

    expect(readDataLinks({ files: [file], read })).toEqual([
      { owner: 'events', from: 'search', field: 'doc', to: 'events' },
    ])
  })

  it('reads an area’s list only at the fixed path, in the area’s own folder', () => {
    const text = "export const DATA_LINKS = [{ from: 'a', field: 'b', to: 'c' }]"
    const elsewhere = ['src/modules/events/data/dataLinks.ts', 'src/modules/dataLinks.ts']
    expect(readDataLinks({ files: elsewhere, read: () => text })).toEqual([])
  })

  it('reads exactly the list the code holds, so a row it can’t read fails here, not silently', async () => {
    const { DATA_LINKS } = await import('../../src/platform/payload/categoryLinks.ts')
    const links = readDataLinks({ files: [FILE], read: (file) => fs.readFileSync(file, 'utf8') })

    expect(links).toEqual(DATA_LINKS.map((link) => ({ owner, ...link })))
    expect(links).toContainEqual({ owner, from: 'events', field: 'categories', to: 'categories' })
  })

  const areaLists = AREAS.map(({ folder }) => [folder, areaDataLinksFile(folder)])

  it.each(areaLists.filter(([, file]) => fs.existsSync(file)))(
    'reads exactly the list %s holds',
    async (area, file) => {
      const { DATA_LINKS } = await import(/* @vite-ignore */ `../../${file}`)
      const links = readDataLinks({ files: [file], read: (path) => fs.readFileSync(path, 'utf8') })

      expect(links).toEqual(DATA_LINKS.map((link) => ({ owner: area, ...link })))
    },
  )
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

  it('allows a link a business area declares to a type it owns', () => {
    const declared = [{ owner: 'news', from: 'events', field: 'categories', to: 'posts' }]
    expect(d2(declared)).toEqual([
      'events: categories (many) → collection:categories',
      'events: other (one) → collection:categories',
      'posts: categories (many) → collection:categories',
    ])
  })

  it('fails the scan on a row whose owner does not own the type it names, naming its list', () => {
    const misplaced = [
      { owner: 'events', from: 'events', field: 'categories', to: 'posts' },
      { owner, from: 'events', field: 'categories', to: 'posts' },
      { owner: 'news', from: 'events', field: 'categories', to: 'no-such-type' },
    ]
    expect(unownedDataLinks(contentTypes, misplaced).map((e) => [e.rule, e.node])).toEqual([
      ['DATA-LINK-NOT-OWNED', areaDataLinksFile('events')],
      ['DATA-LINK-NOT-OWNED', FILE],
      ['DATA-LINK-NOT-OWNED', areaDataLinksFile('news')],
    ])
  })

  it('passes every row its owner owns', () => {
    const owned = [
      { owner: 'news', from: 'events', field: 'categories', to: 'posts' },
      { owner, from: 'events', field: 'categories', to: 'categories' },
    ]
    expect(unownedDataLinks(contentTypes, owned)).toEqual([])
  })

  it('ignores a row a business area writes for a type it does not own', () => {
    // posts are News's: Events can't allow a link to them, and can't allow one to the base's types
    const declared = [
      { owner: 'events', from: 'events', field: 'categories', to: 'posts' },
      { owner: 'events', from: 'posts', field: 'categories', to: 'categories' },
    ]
    expect(d2(declared)).toHaveLength(4)
  })
})
