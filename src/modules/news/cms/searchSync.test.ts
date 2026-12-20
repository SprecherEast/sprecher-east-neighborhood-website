import type { DocToSync } from '@payloadcms/plugin-search/types'
import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { CategoryStore } from '@/platform/lib'
import { inMemoryCategoryStore } from '@/platform/lib/testing/inMemoryCategoryStore'

import { createBeforeSync } from './searchSync'

/** The shared categories a save may name by id, read through the categorized trait's port. */
const STORED = inMemoryCategoryStore([
  { id: '7', slug: 'parks', title: 'Parks' },
  { id: '8', slug: 'streets', title: 'Streets' },
])

const logger = { error: vi.fn() }
const req = { payload: { logger } } as unknown as PayloadRequest

/** Runs the sync the way the search plugin does when a post or an event is saved. */
function sync(
  relationTo: 'posts' | 'events',
  originalDoc: Record<string, unknown>,
  store: CategoryStore = STORED,
) {
  return createBeforeSync(() => store)({
    collectionSlug: relationTo,
    payload: req.payload,
    req,
    originalDoc: { id: 3, slug: 'council', title: 'Council', ...originalDoc },
    searchDoc: { doc: { relationTo, value: '3' }, title: 'Council' } as DocToSync,
  })
}

describe('the search sync', () => {
  it('copies whether an event is cancelled, so search results can say so (#471)', async () => {
    expect(await sync('events', { cancelled: true })).toMatchObject({ cancelled: true })
    expect(await sync('events', { cancelled: false })).toMatchObject({ cancelled: false })
  })

  it('stores posts, which have no such flag, as not cancelled', async () => {
    expect(await sync('posts', {})).toMatchObject({ cancelled: false })
  })

  it('copies the source a post or event names (#492)', async () => {
    const source = { sourceName: 'WisDOT', sourceUrl: 'https://wisconsindot.gov/' }

    expect(await sync('posts', source)).toMatchObject(source)
    expect(await sync('events', {})).toMatchObject({ sourceName: null, sourceUrl: null })
  })

  it('keeps the slug and the search-engine fields, as before', async () => {
    expect(
      await sync('posts', { meta: { title: '', description: 'Agenda', image: { id: 4 } } }),
    ).toMatchObject({
      slug: 'council',
      meta: { title: 'Council', description: 'Agenda', image: 4 },
      categories: [],
    })
  })
})

describe('the search sync: categories (#1878)', () => {
  it('looks up categories saved as ids through the categories store, in one read', async () => {
    const findByIds = vi.fn(STORED.findByIds)

    const entry = await sync('posts', { categories: [8, '7'] }, { ...STORED, findByIds })

    expect(entry.categories).toEqual([
      { relationTo: 'categories', categoryID: '8', title: 'Streets' },
      { relationTo: 'categories', categoryID: '7', title: 'Parks' },
    ])
    expect(findByIds).toHaveBeenCalledTimes(1)
    expect(findByIds).toHaveBeenCalledWith(['8', '7'])
  })

  it('copies loaded categories as they are, in the editor’s order among the looked-up ones', async () => {
    const entry = await sync('events', { categories: [{ id: 9, title: 'Schools' }, 7, null] })

    expect(entry.categories).toEqual([
      { relationTo: 'categories', categoryID: '9', title: 'Schools' },
      { relationTo: 'categories', categoryID: '7', title: 'Parks' },
    ])
  })

  it('logs and leaves out a category the store does not have', async () => {
    logger.error.mockClear()

    const entry = await sync('posts', { categories: [7, 99] })

    expect(entry.categories).toEqual([
      { relationTo: 'categories', categoryID: '7', title: 'Parks' },
    ])
    expect(logger.error).toHaveBeenCalledWith(
      'Category 99 not found when syncing posts 3 to search',
    )
  })

  it('reads through a store over the request’s Payload', async () => {
    const storeFor = vi.fn(() => STORED)

    await createBeforeSync(storeFor)({
      collectionSlug: 'posts',
      payload: req.payload,
      req,
      originalDoc: { id: 3, categories: [7] },
      searchDoc: { doc: { relationTo: 'posts', value: '3' }, title: 'Council' } as DocToSync,
    })

    expect(storeFor).toHaveBeenCalledWith(req.payload)
  })

  it('asks the store nothing when every category is already loaded', async () => {
    const findByIds = vi.fn(STORED.findByIds)

    await sync('posts', { categories: [{ id: 7, title: 'Parks' }] }, { ...STORED, findByIds })

    expect(findByIds).not.toHaveBeenCalled()
  })
})
