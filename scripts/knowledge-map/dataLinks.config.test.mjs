import fs from 'node:fs'

import { beforeAll, describe, expect, it } from 'vitest'

import { AREAS, CONTENT_BASE, areaDataLinksFile } from '../architecture/model.mjs'
import { describeFields } from '../content-types/fields.mjs'

/*
 * The declared data links (rule D2), the content base's (#1778) and each business area's (#1879),
 * name real fields. The scan names a field
 * by the data model's path (`describeFields`: `layout{archive}.categories`, `rows[].category`, a
 * field in unnamed tabs at its parent's level), so this resolves each row with that same function
 * on the loaded Payload config: the test accepts exactly the paths the scan matches.
 */

let config

beforeAll(async () => {
  const { loadConfig } = await import('../../src/platform/payload/testing/accessHarness.ts')
  config = await loadConfig()
}, 60_000)

/** What the field at `path` of content type `slug` points at, or null when there is no such field. */
function targetsOf(slug, path) {
  const type = [...config.collections, ...config.globals].find((entry) => entry.slug === slug)
  if (!type) return null
  const row = describeFields(type.fields ?? []).find((candidate) => candidate.path === path)
  return row?.link?.to ?? null
}

describe('a declared data link’s path, as the scan names it', () => {
  it.each([
    ['a top-level field', 'events', 'categories'],
    ['a field inside unnamed tabs', 'posts', 'categories'],
    ['a field in a block', 'pages', 'layout{archive}.categories'],
    ['a field in an array in a block', 'pages', 'layout{eventsThisWeek}.rows[].category'],
    ['a field of a global', 'publish-rule-settings', 'categories'],
  ])('resolves %s (%s: %s) to the categories', (_label, slug, path) => {
    expect(targetsOf(slug, path)).toEqual(['categories'])
  })

  it('resolves no field for a path the scan would not name', () => {
    expect(targetsOf('events', 'categories (many)')).toBeNull()
    expect(targetsOf('pages', 'layout.categories')).toBeNull()
    expect(targetsOf('no-such-type', 'categories')).toBeNull()
  })
})

describe('the content base’s declared data links', async () => {
  const { DATA_LINKS } = await import('../../src/platform/payload/categoryLinks.ts')

  it.each(DATA_LINKS.map((link) => [`${link.from}: ${link.field}`, link]))(
    '%s is a relation field to a type the base owns',
    (_name, { from, field, to }) => {
      expect(CONTENT_BASE.types).toContain(to)
      expect(targetsOf(from, field)).toEqual([to])
    },
  )
})

describe('each business area’s declared data links', async () => {
  const lists = await Promise.all(
    AREAS.map(async ({ folder }) => {
      const file = areaDataLinksFile(folder)
      if (!fs.existsSync(file)) return []
      const { DATA_LINKS } = await import(/* @vite-ignore */ `../../${file}`)
      return DATA_LINKS.map((link) => [`${folder}, ${link.from}: ${link.field}`, link])
    }),
  )

  // A link field may point at several types (a page, a post or an event): the row names one of them
  it.each(lists.flat())(
    '%s is a relation field that can point at the type it names',
    (_name, link) => {
      expect(CONTENT_BASE.types).not.toContain(link.to)
      expect(targetsOf(link.from, link.field)).toContain(link.to)
    },
  )
})
