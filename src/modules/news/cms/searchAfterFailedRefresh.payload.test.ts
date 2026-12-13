import { revalidatePath } from 'next/cache'
import type { Payload } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { bootPayload, paragraph } from '@/platform/payload/testing/inMemoryPayload'

// A save refreshes the site's pages, which needs Next.js; here the refresh can be made to fail
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * A save whose page refresh fails still keeps search in step with what was saved (#1670), on real
 * Payload (in-memory SQLite) with the search plugin as configured. The refresh runs in a hook
 * before the plugin's sync, and the database keeps no transactions, so a refresh that threw used
 * to leave the save written and the search entry as it was: an edited item kept its old title, a
 * withdrawn one stayed listed.
 */

let payload: Payload

beforeAll(async () => {
  ;({ payload } = await bootPayload())
}, 60_000)

afterEach(() => {
  vi.mocked(revalidatePath).mockReset()
})

const refreshFails = () =>
  vi.mocked(revalidatePath).mockImplementation(() => {
    throw new Error('The pages could not be refreshed.')
  })

type Collection = 'posts' | 'events'
const AS_SERVER = { overrideAccess: true } as const
let made = 0

/** A published post or event, saved while refreshing works. */
async function published(collection: Collection) {
  made += 1
  const fields = {
    title: `Item ${made}`,
    slug: `item-${made}`,
    content: paragraph(`Text ${made}.`),
    _status: 'published' as const,
    ...(collection === 'events' && { date: '2027-03-01T12:00:00.000Z' }),
  }
  const doc = await payload.create({ collection, data: fields as never, ...AS_SERVER })
  return doc.id
}

/** The item's search entries, by title. */
async function searchTitles(collection: Collection, id: number | string) {
  const { docs } = await payload.find({
    collection: 'search',
    where: { 'doc.value': { equals: id }, 'doc.relationTo': { equals: collection } },
    depth: 0,
    ...AS_SERVER,
  })
  return docs.map((entry) => entry.title)
}

describe.each<Collection>(['posts', 'events'])(
  'saving %s when refreshing the pages fails',
  (collection) => {
    it('updates the search entry to the edited title', async () => {
      const id = await published(collection)
      refreshFails()

      await payload.update({ collection, id, data: { title: 'Renamed' }, ...AS_SERVER })

      expect(revalidatePath).toHaveBeenCalled()
      expect(await searchTitles(collection, id)).toEqual(['Renamed'])
    })

    it('removes the search entry of an item taken back to draft', async () => {
      const id = await published(collection)
      expect(await searchTitles(collection, id)).toHaveLength(1)
      refreshFails()

      const doc = await payload.update({ collection, id, data: { _status: 'draft' }, ...AS_SERVER })

      expect(doc._status).toBe('draft')
      expect(await searchTitles(collection, id)).toEqual([])
    })

    it('logs the failed refresh as a warning, with the collection and the item', async () => {
      const id = await published(collection)
      const warn = vi.spyOn(payload.logger, 'warn')
      refreshFails()

      try {
        await payload.update({ collection, id, data: { title: 'Logged' }, ...AS_SERVER })

        expect(warn).toHaveBeenCalledWith(
          expect.objectContaining({ collection, err: expect.any(Error) }),
          expect.stringContaining(`${collection} `),
        )
      } finally {
        warn.mockRestore()
      }
    })
  },
)
