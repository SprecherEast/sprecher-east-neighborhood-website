import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, LINK_CORRECTIONS, up } from '@/migrations/20261229_060000_resource_links'
import {
  createMigratedDatabase,
  type TestDatabase,
  withLaterColumns,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `resource_links` migration (#2207), run the way production runs it: every migration before
 * it, then this one. It corrects the link of a resource that still has the known wrong address, in
 * the published record and in the newest version, which Admin opens. A record an editor changed is
 * left alone, and rolling back puts the old addresses back.
 */

const MIGRATION = '20261229_060000_resource_links'
const EDITED = 'https://example.org/chosen-by-an-editor'
const [park, sanctuary, library] = LINK_CORRECTIONS as unknown as [
  Correction,
  Correction,
  Correction,
]
type Correction = (typeof LINK_CORRECTIONS)[number]

let database: TestDatabase

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

// The refresh hooks need a running Next.js server
const context = { disableRevalidate: true }

const publish = async (title: string, url: string) => {
  const resource = await withLaterColumns(database, () =>
    database.payload.create({
      collection: 'resources',
      data: { title, url, category: 'parks', _status: 'published' },
      context,
      overrideAccess: true,
    }),
  )
  return resource.id
}

const edit = (id: number, data: { title?: string; url?: string }, draft = false) =>
  withLaterColumns(database, () =>
    database.payload.update({
      collection: 'resources',
      id,
      data: { ...data, _status: draft ? 'draft' : 'published' },
      draft,
      context,
      overrideAccess: true,
    }),
  )

/** The link visitors get, and the one Admin opens (the newest version). */
const links = (id: number) =>
  withLaterColumns(database, async () => {
    const read = (draft: boolean) =>
      database.payload.findByID({ collection: 'resources', id, draft, overrideAccess: true })
    return { live: (await read(false)).url, admin: (await read(true)).url }
  })

/** One at a time: `withLaterColumns` changes the tables while each read runs. */
const linksOf = async (ids: number[]) => {
  const found: Awaited<ReturnType<typeof links>>[] = []
  for (const id of ids) found.push(await links(id))
  return found
}

const modified = async (id: number) =>
  (
    await database.query<{ at: string }>(`SELECT updated_at AS at FROM resources WHERE id = ${id}`)
  )[0]?.at

const both = (url: string) => ({ live: url, admin: url })

describe('the resource_links migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('corrects each known wrong link, live and in Admin, and rolls back', async () => {
    const ids: number[] = []
    for (const { title, wrong } of LINK_CORRECTIONS) ids.push(await publish(title, wrong))

    await database.run(up)
    expect(await linksOf(ids)).toEqual(LINK_CORRECTIONS.map((c) => both(c.right)))

    await database.run(down)
    expect(await linksOf(ids)).toEqual(LINK_CORRECTIONS.map((c) => both(c.wrong)))
  })

  it('leaves a link an editor changed, both ways', async () => {
    const id = await publish(park.title, park.wrong)
    await edit(id, { url: EDITED })

    await database.run(up)
    expect(await links(id)).toEqual(both(EDITED))
    await database.run(down)
    expect(await links(id)).toEqual(both(EDITED))
  })

  it("corrects the live link and keeps an editor's waiting draft", async () => {
    const id = await publish(sanctuary.title, sanctuary.wrong)
    await edit(id, { url: EDITED }, true)
    const before = await modified(id)

    await database.run(up)
    expect(await links(id)).toEqual({ live: sanctuary.right, admin: EDITED })
    // A newer record would make Admin stop counting the draft as unpublished
    expect(await modified(id)).toBe(before)
  })

  it('leaves another resource that links to an old address on purpose', async () => {
    const id = await publish('Mineral Point Park', park.wrong)

    await database.run(up)
    expect(await links(id)).toEqual(both(park.wrong))
  })

  it('keeps the earlier versions as they were saved', async () => {
    const id = await publish(library.title, library.wrong)
    await edit(id, { url: library.wrong })

    await database.run(up)
    const versions = await database.query<{ url: string }>(
      `SELECT version_url AS url FROM _resources_v WHERE parent_id = ${id} ORDER BY id`,
    )
    expect(versions.map(({ url }) => url)).toEqual([library.wrong, library.right])
  })
})
