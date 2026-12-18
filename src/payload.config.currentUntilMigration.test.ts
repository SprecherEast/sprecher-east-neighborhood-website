import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { migrations } from '@/migrations'
import { down, up } from '@/migrations/20261218_124131_current_until'
import {
  createMigratedDatabase,
  insertRawRow,
  type TestDatabase,
} from '@/platform/payload/testing/migratedDatabase'

/**
 * The `current_until` migration (#1817), run the way production runs it: every migration before it,
 * a published post and its saved version, then this one. It adds the optional "Current until" day to
 * posts and their versions, empty for every post already there, so the News list is unchanged until
 * an editor sets one; rolling back removes it again and keeps the posts.
 */

const MIGRATION = '20261218_124131_current_until'
let database: TestDatabase
let postId: number

beforeAll(async () => {
  database = await createMigratedDatabase({ before: MIGRATION })
  postId = await insertRawRow(database, 'posts', {
    title: 'Leaf pickup',
    slug: 'leaf-pickup',
    _status: 'published',
    published_at: '2026-11-01T12:00:00.000Z',
  })
  await insertRawRow(database, '_posts_v', {
    parent_id: postId,
    version_title: 'Leaf pickup',
    version_slug: 'leaf-pickup',
    version__status: 'published',
  })
  await database.run(up)
}, 180_000)

afterAll(async () => {
  await database?.cleanup()
})

const columnsOf = async (table: string) =>
  (await database.query<{ name: string }>(`PRAGMA table_info(${table})`)).map(({ name }) => name)

describe('the current_until migration', () => {
  it('ships', () => {
    expect(migrations.map((migration) => migration.name)).toContain(MIGRATION)
  })

  it('gives posts and their versions the day, empty for a post already there', async () => {
    expect(await columnsOf('posts')).toContain('active_until')
    expect(await columnsOf('_posts_v')).toContain('version_active_until')
    expect(
      await database.query(`SELECT slug, active_until FROM posts WHERE id = ${postId}`),
    ).toEqual([{ slug: 'leaf-pickup', active_until: null }])
    expect(
      await database.query(`SELECT version_active_until FROM _posts_v WHERE parent_id = ${postId}`),
    ).toEqual([{ version_active_until: null }])
  })

  it('takes the day away on rollback, keeping the post, and adds it back once', async () => {
    await database.run(down)
    expect(await columnsOf('posts')).not.toContain('active_until')
    expect(await columnsOf('_posts_v')).not.toContain('version_active_until')
    expect(await database.query(`SELECT slug FROM posts WHERE id = ${postId}`)).toEqual([
      { slug: 'leaf-pickup' },
    ])

    await database.run(up)
    expect(await columnsOf('posts')).toContain('active_until')
    expect(await columnsOf('_posts_v')).toContain('version_active_until')
  })
})
