import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import {
  DIRECT_PUBLISHING_CATEGORY,
  down,
  up,
} from '@/migrations/20261218_120910_publish_switch_on'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * Turning direct publishing on (#1658), run the way production runs it: every migration before it
 * on an empty SQLite file, then this one. It switches the publish rule on with the Community
 * category alone, the owner's word (2026-12-13), replacing whatever list was there; with no
 * Community category it switches it off, so it never stays on with another list. Rolling back
 * switches it off and clears the list. The settings are read as the publisher reads them: the
 * global, past access.
 */

const MIGRATION = '20261218_120910_publish_switch_on'
let database: TestDatabase

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

async function settings() {
  const global = await database.payload.findGlobal({
    slug: 'publish-rule-settings',
    depth: 1,
    overrideAccess: true,
  })
  const slugs = (global.categories ?? []).map((category) =>
    typeof category === 'object' && category !== null ? category.slug : category,
  )
  return { on: global.directPublishing === true, slugs }
}

const category = (slug: string) =>
  insertRawRow(database, 'categories', { title: slug, slug, generate_slug: 0 })

describe('turning direct publishing on', () => {
  it('is a migration that ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
    expect(DIRECT_PUBLISHING_CATEGORY).toBe('community')
  })

  it('leaves the switch off where there is no Community category', async () => {
    await category('meeting')
    await database.run(up)
    expect(await settings()).toEqual({ on: false, slugs: [] })
  })

  it('switches it off where it was on with another list and there is no Community category', async () => {
    const meeting = await database.query<{ id: number }>(
      `SELECT id FROM categories WHERE slug = 'meeting'`,
    )
    await database.payload.updateGlobal({
      slug: 'publish-rule-settings',
      data: { directPublishing: true, categories: [Number(meeting[0]?.id)] },
      overrideAccess: true,
    })
    expect(await settings()).toEqual({ on: true, slugs: ['meeting'] })
    await database.run(up)
    expect(await settings()).toEqual({ on: false, slugs: ['meeting'] })
  })

  it('switches it on with the Community category alone', async () => {
    await category('community')
    await category('taxes-and-budget')
    await database.run(up)
    expect(await settings()).toEqual({ on: true, slugs: ['community'] })
  })

  it('replaces a list an admin set, and running it again lists Community once', async () => {
    const meeting = await database.query<{ id: number }>(
      `SELECT id FROM categories WHERE slug = 'meeting'`,
    )
    await database.payload.updateGlobal({
      slug: 'publish-rule-settings',
      data: { directPublishing: false, categories: [Number(meeting[0]?.id)] },
      overrideAccess: true,
    })
    await database.run(up)
    await database.run(up)
    expect(await settings()).toEqual({ on: true, slugs: ['community'] })
  })

  it('rolling back switches it off and clears the list, and applying again turns it on', async () => {
    await database.run(down)
    expect(await settings()).toEqual({ on: false, slugs: [] })
    await database.run(up)
    expect(await settings()).toEqual({ on: true, slugs: ['community'] })
  })
})
